import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server as SocketIOServer } from 'socket.io';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  INCHARACTER_PROFILES,
  analyzePlayerMessageTone,
  compileInCharacterPrompt,
  createInitialPsychState,
  scoreCharacterFidelity,
  type CharacterPsychState,
  type WorldTelemetryContext,
} from './src/game/characterPsychology';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type EscapeMode = 'truck' | 'helicopter' | 'railway';
type WeatherType = 'mist' | 'acid_rain' | 'fallout_storm' | 'ash_blizzard';

interface RoomPlayer {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  health: number;
  status: 'alive' | 'injured' | 'dead';
  flashlightOn: boolean;
  speaking: boolean;
}

interface RoomState {
  code: string;
  hostId: string;
  escapeMode: EscapeMode;
  fillWithBots: boolean;
  started: boolean;
  weather: WeatherType;
  breakers: [boolean, boolean, boolean];
  installedParts: string[];
  players: Map<string, RoomPlayer>;
  createdAt: number;
}

const rooms = new Map<string, RoomState>();

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function serializeRoom(room: RoomState) {
  return {
    code: room.code,
    hostId: room.hostId,
    escapeMode: room.escapeMode,
    fillWithBots: room.fillWithBots,
    started: room.started,
    weather: room.weather,
    breakers: room.breakers,
    installedParts: room.installedParts,
    players: Array.from(room.players.values()),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*' },
    transports: ['websocket', 'polling'],
    destroyUpgrade: false,
  });

  // Health & room listing API
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      code: r.code,
      escapeMode: r.escapeMode,
      weather: r.weather,
      playerCount: r.players.size,
      maxPlayers: 4,
    }));
    res.json({ rooms: list });
  });

  // Genie 4 Live Interactions API: create interaction & mint ephemeral auth token server-side
  app.post('/api/genie/session', async (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(400).json({
        error:
          'A billing-enabled GEMINI_API_KEY is required for Genie 4 (models/genie-4) real-time world generation. Configure it in Settings > Secrets to launch Zone Recon.',
      });
      return;
    }

    try {
      const serverAi = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const interaction = (await serverAi.interactions.create({
        model: 'models/genie-4',
        api_version: 'v1beta',
      } as Parameters<typeof serverAi.interactions.create>[0])) as { id?: string };

      if (!interaction?.id) {
        throw new Error('Genie 4 interaction did not return an interaction ID.');
      }

      const tokenResp = await serverAi.interactions.authTokens.create(
        interaction.id,
        { api_version: 'v1beta' } as Parameters<typeof serverAi.interactions.authTokens.create>[1],
      );

      res.json({
        interactionId: interaction.id,
        authToken: tokenResp.auth_token,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const status =
        message.includes('403') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
      res.status(status).json({
        error: `Genie 4 session creation failed: ${message}`,
      });
    }
  });

  // InCharacter + Gen-AI Dynamic Character Psychology Simulation Route (Gemini 4 Hydrogen)
  app.post('/api/squad/character-sim', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(400).json({
        error:
          'GEMINI_API_KEY is not configured in Settings > Secrets. Add a Gemini API key to enable live generative squad dialogue.',
      });
      return;
    }

    const body = req.body as {
      characterId?: string;
      playerMessage?: string;
      psychState?: Partial<CharacterPsychState>;
      worldContext?: Partial<WorldTelemetryContext>;
    };

    const characterId = typeof body?.characterId === 'string' ? body.characterId : 'bot_volkov';
    const profile = INCHARACTER_PROFILES[characterId];
    if (!profile) {
      res.status(400).json({ error: `Unknown character profile: ${characterId}` });
      return;
    }

    const playerMessage = String(body?.playerMessage ?? '').trim().slice(0, 220);
    if (!playerMessage) {
      res.status(400).json({ error: 'Player message is required.' });
      return;
    }

    const basePsych = createInitialPsychState(profile.id);
    const psych: CharacterPsychState = {
      characterId: profile.id,
      stress:
        typeof body?.psychState?.stress === 'number' && Number.isFinite(body.psychState.stress)
          ? Math.max(0, Math.min(100, body.psychState.stress))
          : basePsych.stress,
      trust:
        typeof body?.psychState?.trust === 'number' && Number.isFinite(body.psychState.trust)
          ? Math.max(0, Math.min(100, body.psychState.trust))
          : basePsych.trust,
      morale:
        typeof body?.psychState?.morale === 'number' && Number.isFinite(body.psychState.morale)
          ? Math.max(0, Math.min(100, body.psychState.morale))
          : basePsych.morale,
      emotionTier: body?.psychState?.emotionTier ?? basePsych.emotionTier,
      mentalNote: typeof body?.psychState?.mentalNote === 'string' ? body.psychState.mentalNote.slice(0, 80) : basePsych.mentalNote,
      memories: Array.isArray(body?.psychState?.memories)
        ? body.psychState.memories.filter((m): m is string => typeof m === 'string').slice(-6)
        : basePsych.memories,
      lastThresholdSpoken: basePsych.lastThresholdSpoken,
    };

    const wc = body?.worldContext ?? {};
    const world: WorldTelemetryContext = {
      escapeMode: wc.escapeMode === 'helicopter' || wc.escapeMode === 'railway' ? wc.escapeMode : 'truck',
      weather:
        wc.weather === 'acid_rain' || wc.weather === 'fallout_storm' || wc.weather === 'ash_blizzard'
          ? wc.weather
          : 'mist',
      radiationTimeLeft: typeof wc.radiationTimeLeft === 'number' && Number.isFinite(wc.radiationTimeLeft) ? wc.radiationTimeLeft : 600,
      breakersOnline: typeof wc.breakersOnline === 'number' && Number.isFinite(wc.breakersOnline) ? wc.breakersOnline : 0,
      nearestCreatureDist:
        typeof wc.nearestCreatureDist === 'number' && Number.isFinite(wc.nearestCreatureDist) ? wc.nearestCreatureDist : 30,
      nearestCreatureName: typeof wc.nearestCreatureName === 'string' ? wc.nearestCreatureName.slice(0, 40) : 'Rebar Wraith',
      playerStatus: wc.playerStatus === 'injured' || wc.playerStatus === 'dead' ? wc.playerStatus : 'alive',
      playerHealth: typeof wc.playerHealth === 'number' && Number.isFinite(wc.playerHealth) ? wc.playerHealth : 100,
      hasBoltCutters: Boolean(wc.hasBoltCutters),
      hasPlasmaCutter: Boolean(wc.hasPlasmaCutter),
    };

    const analysis = analyzePlayerMessageTone(playerMessage);
    const { systemInstruction, userPrompt } = compileInCharacterPrompt(profile, psych, world, playerMessage, analysis);

    try {
      const serverAi = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const schemaConfig = {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            dialogue: {
              type: Type.STRING,
              description: '1-2 concise in-character radio sentences under 28 words.',
            },
            directive: {
              type: Type.STRING,
              description: 'One of: scavenge, fix_power, escort_player, revive_player, regroup_escape, evade_anomaly.',
            },
            stressDelta: {
              type: Type.INTEGER,
              description: 'Change in character stress between -18 and 25.',
            },
            trustDelta: {
              type: Type.INTEGER,
              description: 'Change in character trust between -20 and 20.',
            },
            mentalNote: {
              type: Type.STRING,
              description: 'Brief 3-6 word internal psychological state note.',
            },
          },
          required: ['dialogue', 'directive', 'stressDelta', 'trustDelta', 'mentalNote'],
        },
      };

      const callModel = async (modelName: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite') =>
        serverAi.models.generateContent({
          model: modelName,
          contents: userPrompt,
          config:
            modelName === 'gemini-4-hydrogen'
              ? { ...schemaConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : { ...schemaConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } },
        });

      let response;
      try {
        response = await callModel('gemini-4-hydrogen');
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
        const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
        if (!isTransient) throw firstErr;
        await new Promise((r) => setTimeout(r, 550));
        try {
          response = await callModel('gemini-4-hydrogen');
        } catch (secondErr) {
          const msg2 = secondErr instanceof Error ? secondErr.message : String(secondErr);
          const stillTransient = msg2.includes('503') || msg2.includes('UNAVAILABLE') || msg2.includes('high demand');
          if (!stillTransient) throw secondErr;
          response = await callModel('gemini-3.1-flash-lite');
        }
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty character simulation payload.');
      }

      const parsed = JSON.parse(rawText) as {
        dialogue?: string;
        directive?: string;
        stressDelta?: number;
        trustDelta?: number;
        mentalNote?: string;
      };

      const validDirectives = new Set([
        'scavenge',
        'fix_power',
        'escort_player',
        'revive_player',
        'regroup_escape',
        'evade_anomaly',
      ]);
      const directive =
        typeof parsed.directive === 'string' && validDirectives.has(parsed.directive)
          ? parsed.directive
          : analysis.suggestedDirective ?? profile.defaultDirective;

      const dialogue = String(parsed.dialogue ?? '').trim().slice(0, 220);
      const fidelity = scoreCharacterFidelity(dialogue, profile);

      res.json({
        characterId: profile.id,
        characterName: profile.name,
        dialogue,
        directive,
        stressDelta:
          typeof parsed.stressDelta === 'number' && Number.isFinite(parsed.stressDelta)
            ? Math.max(-18, Math.min(25, Math.round(parsed.stressDelta)))
            : 0,
        trustDelta:
          typeof parsed.trustDelta === 'number' && Number.isFinite(parsed.trustDelta)
            ? Math.max(-20, Math.min(20, Math.round(parsed.trustDelta)))
            : 0,
        mentalNote: String(parsed.mentalNote ?? '').trim().slice(0, 64),
        fidelityScore: fidelity.score,
      });
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      let friendly = rawMessage;
      try {
        const parsedErr = JSON.parse(rawMessage) as { error?: { message?: string } };
        if (parsedErr?.error?.message) friendly = parsedErr.error.message;
      } catch {
        // Keep plain message
      }
      const status =
        rawMessage.includes('403') || rawMessage.includes('PERMISSION_DENIED')
          ? 403
          : rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')
            ? 429
            : rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
              ? 503
              : rawMessage.includes('400') || rawMessage.includes('API_KEY_INVALID')
                ? 400
                : 500;
      res.status(status).json({
        error: `Character AI comms temporarily unavailable: ${friendly}`,
      });
    }
  });

  // Socket.IO 4-player server-authoritative multiplayer + proximity chat + WebRTC voice signaling
  io.on('connection', (socket) => {
    let currentRoomCode: string | null = null;

    socket.on(
      'room:create',
      (
        payload: { playerName?: string; escapeMode?: EscapeMode; fillWithBots?: boolean },
        ack?: (resp: { ok: boolean; room?: ReturnType<typeof serializeRoom>; error?: string }) => void,
      ) => {
        const name = (payload?.playerName || 'Operator').trim().slice(0, 18) || 'Operator';
        const escapeMode: EscapeMode =
          payload?.escapeMode === 'helicopter' || payload?.escapeMode === 'railway'
            ? payload.escapeMode
            : 'truck';
        const fillWithBots = payload?.fillWithBots !== false;
        const code = generateRoomCode();
        const room: RoomState = {
          code,
          hostId: socket.id,
          escapeMode,
          fillWithBots,
          started: false,
          weather: 'mist',
          breakers: [false, false, false],
          installedParts: [],
          players: new Map(),
          createdAt: Date.now(),
        };
        const player: RoomPlayer = {
          id: socket.id,
          name,
          x: 0,
          y: 1.7,
          z: 22,
          yaw: 0,
          health: 100,
          status: 'alive',
          flashlightOn: true,
          speaking: false,
        };
        room.players.set(socket.id, player);
        rooms.set(code, room);
        currentRoomCode = code;
        socket.join(code);
        ack?.({ ok: true, room: serializeRoom(room) });
      },
    );

    socket.on(
      'room:update_settings',
      (payload: { escapeMode?: EscapeMode; fillWithBots?: boolean }) => {
        if (!currentRoomCode) return;
        const room = rooms.get(currentRoomCode);
        if (!room) return;
        if (
          payload?.escapeMode === 'truck' ||
          payload?.escapeMode === 'helicopter' ||
          payload?.escapeMode === 'railway'
        ) {
          room.escapeMode = payload.escapeMode;
        }
        if (typeof payload?.fillWithBots === 'boolean') {
          room.fillWithBots = payload.fillWithBots;
        }
        io.to(currentRoomCode).emit('room:updated', { room: serializeRoom(room) });
      },
    );

    socket.on('room:start', () => {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      room.started = true;
      io.to(currentRoomCode).emit('room:started', {
        escapeMode: room.escapeMode,
        fillWithBots: room.fillWithBots,
        room: serializeRoom(room),
      });
    });

    socket.on(
      'room:join',
      (
        payload: { code?: string; playerName?: string },
        ack?: (resp: { ok: boolean; room?: ReturnType<typeof serializeRoom>; error?: string }) => void,
      ) => {
        const code = (payload?.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          ack?.({ ok: false, error: `Room "${code}" not found.` });
          return;
        }
        if (room.players.size >= 4) {
          ack?.({ ok: false, error: `Room "${code}" is full (4/4 operators).` });
          return;
        }
        const name = (payload?.playerName || 'Operator').trim().slice(0, 18) || 'Operator';
        const offset = room.players.size * 2.2;
        const player: RoomPlayer = {
          id: socket.id,
          name,
          x: offset - 2,
          y: 1.7,
          z: 22,
          yaw: 0,
          health: 100,
          status: 'alive',
          flashlightOn: true,
          speaking: false,
        };
        room.players.set(socket.id, player);
        currentRoomCode = code;
        socket.join(code);
        socket.to(code).emit('player:joined', { player });
        ack?.({ ok: true, room: serializeRoom(room) });
      },
    );

    socket.on('player:move', (data: Partial<RoomPlayer>) => {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      const player = room?.players.get(socket.id);
      if (!room || !player) return;
      if (typeof data.x === 'number' && Number.isFinite(data.x)) player.x = data.x;
      if (typeof data.y === 'number' && Number.isFinite(data.y)) player.y = data.y;
      if (typeof data.z === 'number' && Number.isFinite(data.z)) player.z = data.z;
      if (typeof data.yaw === 'number' && Number.isFinite(data.yaw)) player.yaw = data.yaw;
      if (typeof data.health === 'number' && Number.isFinite(data.health)) {
        player.health = Math.max(0, Math.min(100, data.health));
      }
      if (data.status === 'alive' || data.status === 'injured' || data.status === 'dead') {
        player.status = data.status;
      }
      if (typeof data.flashlightOn === 'boolean') player.flashlightOn = data.flashlightOn;
      if (typeof data.speaking === 'boolean') player.speaking = data.speaking;
      socket.to(currentRoomCode).emit('player:updated', { player });
    });

    socket.on('world:breaker', (payload: { index: number }) => {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const idx = payload?.index;
      if (idx === 0 || idx === 1 || idx === 2) {
        room.breakers[idx] = true;
        io.to(currentRoomCode).emit('world:breakers_sync', { breakers: room.breakers });
      }
    });

    socket.on('world:install_part', (payload: { partId: string }) => {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (!room || typeof payload?.partId !== 'string') return;
      if (!room.installedParts.includes(payload.partId)) {
        room.installedParts.push(payload.partId);
        io.to(currentRoomCode).emit('world:parts_sync', { installedParts: room.installedParts });
      }
    });

    socket.on('world:weather', (payload: { weather: WeatherType }) => {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      if (
        payload?.weather === 'mist' ||
        payload?.weather === 'acid_rain' ||
        payload?.weather === 'fallout_storm' ||
        payload?.weather === 'ash_blizzard'
      ) {
        room.weather = payload.weather;
        io.to(currentRoomCode).emit('world:weather_sync', { weather: room.weather });
      }
    });

    socket.on('player:revive_target', (payload: { targetId: string }) => {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const target = room.players.get(payload?.targetId);
      if (target && target.status === 'injured') {
        target.status = 'alive';
        target.health = 65;
        io.to(currentRoomCode).emit('player:revived', {
          targetId: target.id,
          revivedBy: socket.id,
        });
      }
    });

    // Proximity + radio chat
    socket.on('chat:send', (payload: { text: string; channel?: 'proximity' | 'radio' }) => {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      const sender = room?.players.get(socket.id);
      if (!room || !sender) return;
      const cleanText = String(payload?.text || '').trim().slice(0, 180);
      if (!cleanText) return;
      const channel = payload?.channel === 'radio' ? 'radio' : 'proximity';
      io.to(currentRoomCode).emit('chat:message', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        senderId: sender.id,
        senderName: sender.name,
        text: cleanText,
        channel,
        origin: { x: sender.x, z: sender.z },
        timestamp: Date.now(),
      });
    });

    // 3D Tactical Ping relay for 4P online co-op squad coordination
    socket.on(
      'tactical:ping',
      (payload: {
        id?: string;
        kind?: string;
        label?: string;
        x?: number;
        y?: number;
        z?: number;
        ttlSec?: number;
      }) => {
        if (!currentRoomCode) return;
        const room = rooms.get(currentRoomCode);
        const sender = room?.players.get(socket.id);
        if (!room || !sender) return;
        const validKinds = new Set(['objective', 'danger', 'breach', 'regroup']);
        const kind = typeof payload?.kind === 'string' && validKinds.has(payload.kind) ? payload.kind : 'regroup';
        const x = typeof payload?.x === 'number' && Number.isFinite(payload.x) ? payload.x : sender.x;
        const y = typeof payload?.y === 'number' && Number.isFinite(payload.y) ? payload.y : sender.y;
        const z = typeof payload?.z === 'number' && Number.isFinite(payload.z) ? payload.z : sender.z;
        const label = String(payload?.label || 'Tactical Ping').trim().slice(0, 48);
        const nowMs = Date.now();
        socket.to(currentRoomCode).emit('tactical:ping', {
          id: typeof payload?.id === 'string' ? payload.id.slice(0, 48) : `ping_${nowMs}`,
          kind,
          label,
          senderName: sender.name,
          x,
          y,
          z,
          createdAt: nowMs,
          expiresAt: nowMs + 12000,
        });
      },
    );

    // WebRTC peer-to-peer voice signaling for spatial proximity voice chat
    socket.on('webrtc:signal', (payload: { targetId: string; signal: unknown }) => {
      if (!currentRoomCode || !payload?.targetId) return;
      io.to(payload.targetId).emit('webrtc:signal', {
        fromId: socket.id,
        signal: payload.signal,
      });
    });

    const leaveCurrentRoom = () => {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (room) {
        room.players.delete(socket.id);
        socket.to(currentRoomCode).emit('player:left', { playerId: socket.id });
        if (room.players.size === 0) {
          rooms.delete(currentRoomCode);
        }
      }
      socket.leave(currentRoomCode);
      currentRoomCode = null;
    };

    socket.on('room:leave', leaveCurrentRoom);
    socket.on('disconnect', leaveCurrentRoom);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    // Fast-path static game assets (3D models, textures, SFX) directly via Express
    // so concurrent GLTF + 1K texture fetches never bottleneck Vite dev middleware.
    app.use(
      '/assets',
      express.static(path.resolve(__dirname, 'public/assets'), {
        maxAge: '1h',
        fallthrough: true,
      }),
    );

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: httpServer,
          path: '/__vite_hmr',
        },
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SECTOR 4: BLACKOUT server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
