import type { Socket } from 'socket.io-client';

interface PeerAudioEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  gainNode?: GainNode;
  pannerNode?: PannerNode;
}

/**
 * Spatialized WebRTC proximity voice chat over Socket.IO signaling.
 * Remote voices attenuate realistically by 3D distance in the Chernobyl facility.
 */
export class ProximityVoiceManager {
  private localStream: MediaStream | null = null;
  private peers = new Map<string, PeerAudioEntry>();
  private audioCtx: AudioContext | null = null;
  private socket: Socket | null = null;
  private micEnabled = false;

  public async toggleMicrophone(socket: Socket | null, remotePeerIds: string[]): Promise<{ active: boolean; error?: string }> {
    this.socket = socket;

    if (this.micEnabled) {
      this.stop();
      return { active: false };
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      return { active: false, error: 'Microphone API unavailable in this browser context.' };
    }

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      this.micEnabled = true;

      if (!this.audioCtx) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (Ctx) this.audioCtx = new Ctx();
      }

      if (this.socket) {
        for (const peerId of remotePeerIds) {
          await this.initiatePeer(peerId);
        }
      }
      return { active: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
      return { active: false, error: msg };
    }
  }

  public attachSocket(socket: Socket) {
    this.socket = socket;
    socket.on('webrtc:signal', async (payload: { fromId: string; signal: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } }) => {
      if (!payload?.fromId || !payload?.signal) return;
      let entry = this.peers.get(payload.fromId);
      if (!entry) {
        entry = this.createPeerEntry(payload.fromId);
      }
      try {
        if (payload.signal.sdp) {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(payload.signal.sdp));
          if (payload.signal.sdp.type === 'offer') {
            const answer = await entry.pc.createAnswer();
            await entry.pc.setLocalDescription(answer);
            this.socket?.emit('webrtc:signal', {
              targetId: payload.fromId,
              signal: { sdp: entry.pc.localDescription },
            });
          }
        } else if (payload.signal.candidate) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(payload.signal.candidate));
        }
      } catch {
        // Ignore stale ICE / renegotiation race
      }
    });
  }

  private async initiatePeer(peerId: string) {
    const entry = this.createPeerEntry(peerId);
    const offer = await entry.pc.createOffer();
    await entry.pc.setLocalDescription(offer);
    this.socket?.emit('webrtc:signal', {
      targetId: peerId,
      signal: { sdp: entry.pc.localDescription },
    });
  }

  private createPeerEntry(peerId: string): PeerAudioEntry {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.socket?.emit('webrtc:signal', {
          targetId: peerId,
          signal: { candidate: e.candidate.toJSON() },
        });
      }
    };

    const audioEl = new Audio();
    audioEl.autoplay = true;
    const entry: PeerAudioEntry = { pc, audioEl };

    pc.ontrack = (e) => {
      const stream = e.streams[0];
      if (!stream) return;
      audioEl.srcObject = stream;
      if (this.audioCtx) {
        try {
          const src = this.audioCtx.createMediaStreamSource(stream);
          const panner = this.audioCtx.createPanner();
          panner.panningModel = 'HRTF';
          panner.distanceModel = 'inverse';
          panner.refDistance = 4;
          panner.maxDistance = 35;
          panner.rolloffFactor = 1.4;
          const gain = this.audioCtx.createGain();
          gain.gain.value = 1;
          src.connect(panner);
          panner.connect(gain);
          gain.connect(this.audioCtx.destination);
          entry.pannerNode = panner;
          entry.gainNode = gain;
          audioEl.muted = true; // Output handled via Web Audio panner
        } catch {
          audioEl.muted = false;
        }
      }
    };

    this.peers.set(peerId, entry);
    return entry;
  }

  public updateSpatialPositions(
    listener: { x: number; z: number; yaw: number },
    remotePositions: Array<{ id: string; x: number; z: number }>,
  ) {
    if (!this.audioCtx) return;
    const l = this.audioCtx.listener;
    if (l.positionX) {
      l.positionX.value = listener.x;
      l.positionY.value = 1.7;
      l.positionZ.value = listener.z;
      l.forwardX.value = -Math.sin(listener.yaw);
      l.forwardY.value = 0;
      l.forwardZ.value = -Math.cos(listener.yaw);
    }
    for (const rp of remotePositions) {
      const entry = this.peers.get(rp.id);
      if (entry?.pannerNode?.positionX) {
        entry.pannerNode.positionX.value = rp.x;
        entry.pannerNode.positionY.value = 1.7;
        entry.pannerNode.positionZ.value = rp.z;
      }
    }
  }

  public isMicEnabled(): boolean {
    return this.micEnabled;
  }

  public stop() {
    this.micEnabled = false;
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    for (const entry of this.peers.values()) {
      entry.pc.close();
      entry.audioEl.srcObject = null;
    }
    this.peers.clear();
  }
}
