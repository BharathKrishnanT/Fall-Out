import { GoogleGenAI } from '@google/genai';

export type GenieMoveKey =
  | 'key_w'
  | 'key_a'
  | 'key_s'
  | 'key_d'
  | 'arrow_up'
  | 'arrow_down'
  | 'arrow_left'
  | 'arrow_right';

export interface GenieWorldHandle {
  sendKey: (action: 'key_down' | 'key_up', input: GenieMoveKey) => Promise<void>;
  steerWorld: (text: string) => Promise<void>;
  stop: () => Promise<void>;
}

/**
 * Connects directly from the browser to Genie 4 (models/genie-4) over WebRTC
 * using a short-lived ephemeral auth token minted by our Express backend.
 */
export async function startGenieZoneRecon(
  videoEl: HTMLVideoElement,
  worldPrompt: string,
  onError: (message: string) => void,
  onEnded: () => void,
): Promise<GenieWorldHandle> {
  const resp = await fetch('/api/genie/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  const data = (await resp.json().catch(() => ({}))) as {
    interactionId?: string;
    authToken?: string;
    error?: string;
  };

  if (!resp.ok || !data.interactionId || !data.authToken) {
    throw new Error(data.error || `Server returned ${resp.status} while initializing Genie 4.`);
  }

  const clientAi = new GoogleGenAI({
    apiKey: data.authToken,
    apiVersion: 'v1beta',
  });

  const session = await clientAi.interactions.connect(data.interactionId, {
    transport: 'webrtc',
  });
  session.transport.setVideoElement(videoEl);

  const ended = (async () => {
    try {
      for await (const event of session.receive()) {
        if (event.event_type === 'error') {
          onError(event.error?.message ?? 'Genie 4 session encountered an error.');
        } else if (event.event_type === 'interaction.completed') {
          onEnded();
        }
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    }
  })();

  await session.send({
    event_type: 'world_setup',
    world_prompt: { text: worldPrompt },
  } as Parameters<typeof session.send>[0]);

  const sendKey = async (action: 'key_down' | 'key_up', input: GenieMoveKey) => {
    await session.send({
      event_type: 'user_action',
      action,
      input,
    } as Parameters<typeof session.send>[0]);
  };

  let cooldownUntil = 0;
  const steerWorld = async (text: string) => {
    if (Date.now() < cooldownUntil) return;
    cooldownUntil = Date.now() + 2000;
    for (let i = 0; i < 10; i++) {
      await session.send(text);
      await new Promise((r) => setTimeout(r, 150));
    }
  };

  const stop = async () => {
    try {
      await session.complete();
      await ended;
    } catch {
      session.detach();
    }
  };

  return { sendKey, steerWorld, stop };
}
