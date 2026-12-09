import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { io, type Socket } from 'socket.io-client';
import type {
  BadgeId,
  ChatMessage,
  CraftedItemId,
  EscapeMode,
  GameHudSnapshot,
  PlayMode,
  RemotePlayerState,
  RunConfig,
  TacticalPing,
  WeatherType,
} from './game/types';
import {
  createInitialBlackBoxTelemetry,
  createInitialBlowoutState,
  evaluateEarnedBadges,
} from './game/immersionSystems';
import {
  createInitialBandageState,
  createInitialFieldRadioState,
} from './game/zoneDepthSystems';
import {
  computeEncumbranceState,
  computeRunCreditsEarned,
  createInitialAdaptiveStalkerState,
  createInitialBioScanVaults,
  createInitialCctvFeeds,
  createInitialDetectorState,
  createInitialGearWearState,
  createInitialOperatorRigState,
  createInitialPsySanityState,
  createInitialSleeperSummary,
  evaluateSideContracts,
} from './game/peerHorrorSystems';
import {
  CREDITS_PER_MUTANT_KILL,
  buildWeaponsHudSnapshot,
  createInitialArsenalState,
} from './game/firearms';
import {
  DEFAULT_RADIATION_TIME_SEC,
  computeProximityReception,
  createEmptyInventory,
  createInitialTools,
  createInitialVitals,
} from './game/rules';
import {
  DEFAULT_RUN_CONFIG,
  createInitialTacticalInventory,
  getDailyRunPreset,
} from './game/tacticalAndModes';
import {
  createInitialGasMask,
  createInitialStealthState,
} from './game/operatorAndSurvival';
import {
  auth,
  deriveOperatorCallsign,
  signInWithGoogle,
  signOutOperator,
} from './game/firebase';
import {
  pushCareerToCloud,
  submitLeaderboardRun,
  syncCareerWithCloud,
} from './game/cloudSync';
import { ChernobylEngine } from './game/world/ChernobylEngine';
import { ProximityVoiceManager } from './game/voice';
import {
  loadUserSettings,
  saveUserSettings,
  type UserSettings,
} from './game/settings';
import {
  loadCareerProfile,
  purchaseCareerUpgrade,
  recordRunOutcome,
  saveCareerProfile,
  unlockLoreEntry,
  type CareerProfile,
} from './game/saveSystem';
import {
  evaluateMobilePrompt,
  readBrowserMobileEnv,
  requestMobileFullscreenLandscape,
  type MobileEnvSnapshot,
} from './game/mobilePolicy';
import { TitleScreen } from './components/TitleScreen';
import { IntroCutscene } from './components/IntroCutscene';
import { GameHud } from './components/GameHud';
import { CraftingModal } from './components/CraftingModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { GenieReconModal } from './components/GenieReconModal';
import { FinalCutsceneOverlay } from './components/FinalCutsceneOverlay';
import { PauseAndOutcomeModals } from './components/PauseAndOutcomeModals';
import { SettingsModal } from './components/SettingsModal';
import { LoreArchiveModal } from './components/LoreArchiveModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MobileFullscreenPrompt } from './components/MobileFullscreenPrompt';
import { MobileTouchControls } from './components/MobileTouchControls';
import { RadioTunerModal } from './components/RadioTunerModal';
import { CctvTerminalModal } from './components/CctvTerminalModal';
import { CareerArmoryModal } from './components/CareerArmoryModal';

const INITIAL_HUD: GameHudSnapshot = {
  phase: 'title',
  playMode: 'bots',
  escapeMode: 'truck',
  cameraMode: 'first_person',
  fillWithBots: true,
  weather: 'mist',
  radiationTimeLeft: DEFAULT_RADIATION_TIME_SEC,
  geigerCpm: 45,
  vitals: createInitialVitals(),
  stamina: 100,
  flashlightOn: true,
  flashlightBattery: 100,
  breakers: [false, false, false],
  powerRestored: false,
  inventory: createEmptyInventory(),
  tools: createInitialTools(),
  craftedParts: [],
  installedParts: [],
  creatureDistance: 45,
  creatureState: 'patrol',
  nearbyPrompt: null,
  interactTargetId: null,
  squad: [],
  roomCode: null,
  playerPos: { x: 0, z: 26, yaw: 0 },
  elapsedSec: 0,
  causeOfDeath: null,
  lastEventBanner: null,
  endingKind: null,
  endingCutsceneProgress: 0,
  nearCraftingWorkshop: false,
  workshopDistanceMeters: 14,
  difficulty: 'standard',
  mutators: [],
  dailyDate: null,
  operatorClass: 'engineer',
  gasMask: createInitialGasMask('engineer'),
  stealth: createInitialStealthState(),
  activeMinigame: null,
  boltCooldownSec: 0,
  tactical: createInitialTacticalInventory('standard'),
  escalationPhase: 0,
  escalationLabel: 'PHASE 0 · DORMANT PATROL',
  surgeTimeLeft: 0,
  holdout: null,
  radar: {
    playerX: 0,
    playerZ: 26,
    playerYaw: 0,
    maxRange: 74,
    blips: [],
  },
  loreFoundInRun: 0,
  gamepadConnected: false,
  blowout: createInitialBlowoutState(),
  dynamoCooldownSec: 0,
  activePings: [],
  blackBox: createInitialBlackBoxTelemetry(),
  indoorLightsPowered: 0,
  paBroadcast: null,
  nearestShelter: null,
  ownedArtifacts: [],
  equippedArtifacts: [],
  gridPowerMode: 'floodlights',
  radio: createInitialFieldRadioState(),
  bandage: createInitialBandageState(),
  mimicAlertActive: false,
  adaptiveAi: createInitialAdaptiveStalkerState(),
  psy: createInitialPsySanityState(1),
  rig: createInitialOperatorRigState('engineer', []),
  detector: createInitialDetectorState('echo'),
  encumbrance: computeEncumbranceState({
    craftedPartsCount: 0,
    contrabandCount: 0,
    salvageCount: 0,
    hasHeavyHarness: false,
  }),
  bioScans: createInitialBioScanVaults(),
  sleepers: createInitialSleeperSummary(),
  layoutVariant: 'standard_grid',
  contracts: [],
  gearWear: createInitialGearWearState(false),
  cctvFeeds: createInitialCctvFeeds(),
  nearSecurityDesk: false,
  weapons: buildWeaponsHudSnapshot(createInitialArsenalState(), 4, 4),
};

interface SerializedRoomPayload {
  code: string;
  hostId?: string;
  escapeMode: EscapeMode;
  fillWithBots?: boolean;
  started?: boolean;
  players: RemotePlayerState[];
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ChernobylEngine | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const voiceRef = useRef<ProximityVoiceManager>(new ProximityVoiceManager());

  const [hud, setHud] = useState<GameHudSnapshot>(INITIAL_HUD);
  const [userSettings, setUserSettings] = useState<UserSettings>(() => loadUserSettings());
  const [career, setCareer] = useState<CareerProfile>(() => loadCareerProfile());
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [newlyEarnedBadges, setNewlyEarnedBadges] = useState<BadgeId[]>([]);
  const [lastCreditsEarned, setLastCreditsEarned] = useState(0);
  const [playMode, setPlayMode] = useState<PlayMode>(() => loadCareerProfile().lastPlayMode);
  const [escapeMode, setEscapeMode] = useState<EscapeMode>(() => loadCareerProfile().lastEscapeMode);
  const [runConfig, setRunConfig] = useState<RunConfig>(() => {
    const initial = loadCareerProfile();
    return {
      ...DEFAULT_RUN_CONFIG,
      difficulty: initial.lastDifficulty,
      operatorClass: initial.lastOperatorClass,
    };
  });
  const [fillWithBots, setFillWithBots] = useState(true);
  const [craftingOpen, setCraftingOpen] = useState(false);
  const [radarOpen, setRadarOpen] = useState(false);
  const [radioOpen, setRadioOpen] = useState(false);
  const [cctvOpen, setCctvOpen] = useState(false);
  const [armoryOpen, setArmoryOpen] = useState(false);
  const [loreArchiveOpen, setLoreArchiveOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [mpModalOpen, setMpModalOpen] = useState(false);
  const [genieOpen, setGenieOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [signedInUser, setSignedInUser] = useState<{ uid: string; callsign: string } | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<string | null>(null);
  const [webglContextLost, setWebglContextLost] = useState(false);
  const [mobilePromptDismissed, setMobilePromptDismissed] = useState(false);
  const [mobileEnv, setMobileEnv] = useState<MobileEnvSnapshot>(() => {
    const autostart =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1';
    return readBrowserMobileEnv(false, autostart);
  });
  const [muted, setMuted] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomPlayers, setRoomPlayers] = useState<Array<{ id: string; name: string }>>([]);
  const [mpError, setMpError] = useState<string | null>(null);

  const playerPosRef = useRef({ x: 0, z: 26, yaw: 0 });
  const roomPlayersRef = useRef<Array<{ id: string; name: string }>>([]);
  const roomCodeRef = useRef<string | null>(null);
  const playModeRef = useRef<PlayMode>(playMode);
  const escapeModeRef = useRef<EscapeMode>(escapeMode);
  const runConfigRef = useRef<RunConfig>(runConfig);
  const fillWithBotsRef = useRef(true);
  const userSettingsRef = useRef<UserSettings>(userSettings);
  const careerRef = useRef<CareerProfile>(career);
  const signedInUserRef = useRef<{ uid: string; callsign: string } | null>(null);
  const lastRecordedPhaseRef = useRef<string>('title');

  const mobileEval = evaluateMobilePrompt(mobileEnv);

  useEffect(() => {
    careerRef.current = career;
  }, [career]);

  useEffect(() => {
    signedInUserRef.current = signedInUser;
  }, [signedInUser]);

  // Firebase Auth listener -> lossless cross-device Career & Lore sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) {
        setSignedInUser(null);
        setCloudSyncStatus(null);
        return;
      }
      const callsign = deriveOperatorCallsign(user);
      setSignedInUser({ uid: user.uid, callsign });
      setCloudSyncStatus('Syncing...');
      void syncCareerWithCloud(user.uid, callsign, careerRef.current)
        .then((merged) => {
          const saved = saveCareerProfile(merged);
          setCareer(saved);
          setCloudSyncStatus('Cloud Synced');
        })
        .catch(() => {
          setCloudSyncStatus('Local Only');
        });
    });
    return () => unsub();
  }, []);

  const handleSignInGoogle = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch {
      // User dismissed sign-in popup or offline
    }
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    try {
      await signOutOperator();
    } catch {
      // Ignore sign-out errors
    }
  }, []);

  const syncMobileEnv = useCallback(
    (dismissedOverride?: boolean) => {
      const autostart =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('autostart') === '1';
      const dismissed = dismissedOverride ?? mobilePromptDismissed;
      setMobileEnv(readBrowserMobileEnv(dismissed, autostart));
    },
    [mobilePromptDismissed],
  );

  // Track mobile viewport / orientation / fullscreen changes live
  useEffect(() => {
    const onEnvChange = () => syncMobileEnv();
    window.addEventListener('resize', onEnvChange);
    window.addEventListener('orientationchange', onEnvChange);
    document.addEventListener('fullscreenchange', onEnvChange);
    document.addEventListener('webkitfullscreenchange', onEnvChange);
    return () => {
      window.removeEventListener('resize', onEnvChange);
      window.removeEventListener('orientationchange', onEnvChange);
      document.removeEventListener('fullscreenchange', onEnvChange);
      document.removeEventListener('webkitfullscreenchange', onEnvChange);
    };
  }, [syncMobileEnv]);

  // Sync document.body.dataset.state with active game shell state
  useEffect(() => {
    const mapped =
      hud.phase === 'title'
        ? 'title'
        : hud.phase === 'paused'
          ? 'paused'
          : hud.phase === 'gameover' || hud.phase === 'victory'
            ? 'gameover'
            : 'playing';
    document.body.dataset.state = mapped;
  }, [hud.phase]);

  // Persist run outcome to local career profile + Firestore Cloud & Leaderboard once per completion
  useEffect(() => {
    const prev = lastRecordedPhaseRef.current;
    lastRecordedPhaseRef.current = hud.phase;
    if (
      (hud.phase === 'victory' || hud.phase === 'gameover') &&
      prev !== 'victory' &&
      prev !== 'gameover'
    ) {
      const breakersRepaired = hud.breakers.filter(Boolean).length;
      const finalContracts = evaluateSideContracts(hud.contracts, {
        lockerHides: hud.blackBox.lockerHides,
        contrabandCount: hud.encumbrance.contrabandCount,
        bioScansCompleted: hud.bioScans.filter((b) => b.completed).length,
        psyStability: hud.psy.stability,
        sleepersWoken: hud.sleepers.wokenThisRun,
        ownedArtifactsCount: hud.ownedArtifacts.length,
        victory: hud.phase === 'victory',
      });
      const earnedCredits =
        computeRunCreditsEarned({
          victory: hud.phase === 'victory',
          difficulty: hud.difficulty,
          breakersRepaired,
          contrabandCount: hud.encumbrance.contrabandCount,
          completedContracts: finalContracts,
        }) +
        hud.weapons.mutantsKilled * CREDITS_PER_MUTANT_KILL;
      setLastCreditsEarned(earnedCredits);
      setCareer((current) => {
        const earned = evaluateEarnedBadges({
          victory: hud.phase === 'victory',
          difficulty: hud.difficulty,
          elapsedSec: hud.elapsedSec,
          hitsTaken: hud.blackBox.hitsTaken,
          electroStuns: hud.blackBox.electroStuns,
          blowoutsSurvived: hud.blackBox.blowoutsSurvived,
          totalUnlockedLore: current.unlockedLoreIds.length,
        });
        setNewlyEarnedBadges(earned);
        const { nextProfile, isNewRecord: nextRecord } = recordRunOutcome(current, {
          victory: hud.phase === 'victory',
          escapeMode: hud.escapeMode,
          playMode: hud.playMode,
          elapsedSec: hud.elapsedSec,
          breakersRepaired,
          difficulty: hud.difficulty,
          mutators: hud.mutators,
          dailyDate: hud.dailyDate,
          operatorClass: hud.operatorClass,
          earnedBadges: earned,
          creditsEarned: earnedCredits,
        });
        setIsNewRecord(nextRecord);
        const saved = saveCareerProfile(nextProfile);
        const cloudUser = signedInUserRef.current;
        if (cloudUser) {
          void pushCareerToCloud(cloudUser.uid, cloudUser.callsign, saved).catch(() => {});
          if (hud.phase === 'victory') {
            void submitLeaderboardRun({
              uid: cloudUser.uid,
              callsign: cloudUser.callsign,
              escapeMode: hud.escapeMode,
              difficulty: hud.difficulty,
              operatorClass: hud.operatorClass,
              mutators: hud.mutators,
              dailyDate: hud.dailyDate,
              escapeTimeSec: hud.elapsedSec,
              loreFoundCount: hud.loreFoundInRun,
              badges: saved.unlockedBadges,
            }).catch(() => {});
          }
        }
        return saved;
      });
    } else if (hud.phase === 'playing' || hud.phase === 'title') {
      setIsNewRecord(false);
      setNewlyEarnedBadges([]);
      setLastCreditsEarned(0);
    }
  }, [
    hud.phase,
    hud.breakers,
    hud.escapeMode,
    hud.playMode,
    hud.elapsedSec,
    hud.difficulty,
    hud.mutators,
    hud.dailyDate,
    hud.operatorClass,
    hud.loreFoundInRun,
    hud.blackBox,
    hud.contracts,
    hud.encumbrance.contrabandCount,
    hud.bioScans,
    hud.psy.stability,
    hud.sleepers.wokenThisRun,
    hud.ownedArtifacts.length,
  ]);

  useEffect(() => {
    userSettingsRef.current = userSettings;
    engineRef.current?.applyUserSettings(userSettings);
  }, [userSettings]);

  const handleSettingsChange = useCallback((next: UserSettings) => {
    const saved = saveUserSettings(next);
    setUserSettings(saved);
    engineRef.current?.applyUserSettings(saved);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
      webkitFullscreenElement?: Element | null;
    };
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      try {
        if (typeof document.exitFullscreen === 'function') {
          await document.exitFullscreen();
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          await doc.webkitExitFullscreen();
        }
      } catch {
        // ignore exit restrictions
      }
    } else {
      await requestMobileFullscreenLandscape();
    }
    syncMobileEnv();
  }, [syncMobileEnv]);

  useEffect(() => {
    roomPlayersRef.current = roomPlayers;
  }, [roomPlayers]);

  useEffect(() => {
    roomCodeRef.current = roomCode;
  }, [roomCode]);

  useEffect(() => {
    playModeRef.current = playMode;
  }, [playMode]);

  useEffect(() => {
    escapeModeRef.current = escapeMode;
  }, [escapeMode]);

  useEffect(() => {
    runConfigRef.current = runConfig;
  }, [runConfig]);

  useEffect(() => {
    fillWithBotsRef.current = fillWithBots;
  }, [fillWithBots]);

  const appendChat = useCallback((msg: ChatMessage) => {
    setChatMessages((prev) => [...prev.slice(-24), msg]);
  }, []);

  // Mount Three.js + Jolt + Yuka engine ONCE inside dedicated sibling ref container
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new ChernobylEngine(mountEl, {
      onHudUpdate: (snapshot) => {
        playerPosRef.current = snapshot.playerPos;
        setHud(snapshot);
      },
      onBotChat: (senderName, text, distanceMeters, emotionTier) => {
        appendChat({
          id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: senderName,
          senderName,
          text,
          channel: 'proximity',
          reception: computeProximityReception(distanceMeters, 'proximity'),
          distanceMeters,
          isBot: true,
          emotionTier,
          timestamp: Date.now(),
        });
      },
      onSystemChat: (text) => {
        appendChat({
          id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: 'system',
          senderName: 'Sector Comms',
          text,
          channel: 'system',
          timestamp: Date.now(),
        });
      },
      onOpenCraftingWorkshop: () => {
        setCraftingOpen(true);
      },
      onLocalMoveBroadcast: (state) => {
        if (socketRef.current?.connected) {
          socketRef.current.emit('player:move', {
            ...state,
            speaking: voiceRef.current.isMicEnabled(),
          });
        }
      },
      onBreakerRepaired: (index) => {
        socketRef.current?.emit('world:breaker', { index });
      },
      onPartInstalled: (partId) => {
        socketRef.current?.emit('world:install_part', { partId });
      },
      onWeatherChanged: (weather) => {
        socketRef.current?.emit('world:weather', { weather });
      },
      onReviveRemotePlayer: (targetId) => {
        socketRef.current?.emit('player:revive_target', { targetId });
      },
      onContextStatusChange: (lost) => {
        setWebglContextLost(lost);
      },
      onLoreCollected: (loreId) => {
        setCareer((current) => {
          const { nextProfile, newlyUnlocked } = unlockLoreEntry(current, loreId);
          if (!newlyUnlocked) return current;
          const saved = saveCareerProfile(nextProfile);
          const cloudUser = signedInUserRef.current;
          if (cloudUser) {
            void pushCareerToCloud(cloudUser.uid, cloudUser.callsign, saved).catch(() => {});
          }
          return saved;
        });
      },
      onToggleRadar: () => {
        setRadarOpen((v) => !v);
      },
      onToggleCctv: () => {
        setCctvOpen((v) => !v);
      },
      onTogglePause: () => {
        if (engineRef.current) {
          engineRef.current.setPhase('paused');
        }
      },
      onTacticalPing: (ping) => {
        if (socketRef.current?.connected && roomCodeRef.current) {
          socketRef.current.emit('tactical:ping', ping);
        }
      },
      onMimicChat: (senderName, text, distanceMeters) => {
        appendChat({
          id: `mimic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: 'mimic_anomaly',
          senderName,
          text,
          channel: 'proximity',
          reception: 'faint',
          distanceMeters,
          isBot: true,
          isMimic: true,
          timestamp: Date.now(),
        });
      },
    });

    engine.applyUserSettings(userSettingsRef.current);
    engineRef.current = engine;

    // Support ?autostart=1&mode=truck|helicopter|railway&play=solo|bots|multiplayer&view=1p|3p
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const modeParam = params.get('mode');
      const playParam = params.get('play');
      const viewParam = params.get('view');
      const startEscape: EscapeMode =
        modeParam === 'helicopter' || modeParam === 'railway' ? modeParam : 'truck';
      const startPlay: PlayMode =
        playParam === 'solo' || playParam === 'multiplayer' ? playParam : 'bots';
      setPlayMode(startPlay);
      setEscapeMode(startEscape);
      engine.resetSimulation(
        startPlay,
        startEscape,
        null,
        true,
        1,
        runConfigRef.current,
        careerRef.current.unlockedUpgrades,
      );
      if (viewParam === '3p') {
        engine.setCameraMode('third_person');
      }
      const endingParam = params.get('ending');
      if (
        endingParam === 'victory_truck' ||
        endingParam === 'victory_helicopter' ||
        endingParam === 'victory_railway' ||
        endingParam === 'gameover_creature' ||
        endingParam === 'gameover_radiation'
      ) {
        engine.startEndingCutscene(endingParam);
      } else {
        engine.setPhase('playing');
        if (params.get('locker_test') === '1') {
          engine.positionAtLockerForTest('locker_workshop');
        }
      }
    }

    return () => {
      voiceRef.current.stop();
      socketRef.current?.disconnect();
      socketRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [appendChat]);

  const ensureSocket = useCallback(() => {
    if (socketRef.current) return socketRef.current;
    const socket = io({ transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    voiceRef.current.attachSocket(socket);

    socket.on('player:joined', ({ player }: { player: RemotePlayerState }) => {
      setRoomPlayers((prev) =>
        prev.some((p) => p.id === player.id) ? prev : [...prev, { id: player.id, name: player.name }],
      );
      engineRef.current?.upsertRemotePlayer(player);
      appendChat({
        id: `sys-join-${Date.now()}`,
        senderId: 'system',
        senderName: 'Sector Comms',
        text: `${player.name} joined the squad.`,
        channel: 'system',
        timestamp: Date.now(),
      });
    });

    socket.on('player:left', ({ playerId }: { playerId: string }) => {
      setRoomPlayers((prev) => prev.filter((p) => p.id !== playerId));
      engineRef.current?.removeRemotePlayer(playerId);
    });

    socket.on('player:updated', ({ player }: { player: RemotePlayerState }) => {
      engineRef.current?.upsertRemotePlayer(player);
      voiceRef.current.updateSpatialPositions(playerPosRef.current, [
        { id: player.id, x: player.x, z: player.z },
      ]);
    });

    socket.on('room:updated', ({ room }: { room: SerializedRoomPayload }) => {
      setEscapeMode(room.escapeMode);
      if (typeof room.fillWithBots === 'boolean') {
        setFillWithBots(room.fillWithBots);
      }
      setRoomPlayers(room.players.map((p) => ({ id: p.id, name: p.name })));
      engineRef.current?.previewEscapeMode(room.escapeMode);
    });

    socket.on('room:started', ({ room }: { room: SerializedRoomPayload }) => {
      const nextFill = room.fillWithBots !== false;
      setMpModalOpen(false);
      setGenieOpen(false);
      setCraftingOpen(false);
      setRadioOpen(false);
      setChatMessages([]);
      setPlayMode('multiplayer');
      setEscapeMode(room.escapeMode);
      setFillWithBots(nextFill);
      setRoomCode(room.code);
      setRoomPlayers(room.players.map((p) => ({ id: p.id, name: p.name })));
      engineRef.current?.resetSimulation(
        'multiplayer',
        room.escapeMode,
        room.code,
        nextFill,
        room.players.length,
        runConfigRef.current,
        careerRef.current.unlockedUpgrades,
      );
      room.players.forEach((p) => {
        if (p.id !== socket.id) {
          engineRef.current?.upsertRemotePlayer(p);
        }
      });
      engineRef.current?.setPhase('cutscene');
    });

    socket.on('world:breakers_sync', ({ breakers }: { breakers: [boolean, boolean, boolean] }) => {
      engineRef.current?.syncRemoteBreakers(breakers);
    });

    socket.on('world:parts_sync', ({ installedParts }: { installedParts: CraftedItemId[] }) => {
      engineRef.current?.syncRemoteInstalledParts(installedParts);
    });

    socket.on('world:weather_sync', ({ weather }: { weather: WeatherType }) => {
      engineRef.current?.setWeather(weather, false);
    });

    socket.on('player:revived', ({ targetId }: { targetId: string }) => {
      if (targetId === socket.id) {
        engineRef.current?.triggerRevivedByTeammate();
      }
    });

    socket.on(
      'chat:message',
      (payload: {
        id: string;
        senderId: string;
        senderName: string;
        text: string;
        channel: 'proximity' | 'radio';
        origin: { x: number; z: number };
        timestamp: number;
      }) => {
        const pos = playerPosRef.current;
        const dist = Math.round(Math.hypot(payload.origin.x - pos.x, payload.origin.z - pos.z));
        const reception = computeProximityReception(dist, payload.channel);
        appendChat({
          id: payload.id,
          senderId: payload.senderId,
          senderName: payload.senderName,
          text: payload.text,
          channel: payload.channel,
          reception,
          distanceMeters: dist,
          timestamp: payload.timestamp,
        });
      },
    );

    socket.on('tactical:ping', (ping: TacticalPing) => {
      engineRef.current?.receiveRemotePing(ping);
    });

    return socket;
  }, [appendChat]);

  const handleSelectPlayMode = useCallback((nextMode: PlayMode) => {
    if (nextMode !== 'multiplayer' && roomCodeRef.current) {
      socketRef.current?.emit('room:leave');
      setRoomCode(null);
      setRoomPlayers([]);
    }
    setPlayMode(nextMode);
  }, []);

  const handleSelectEscapeMode = useCallback((nextMode: EscapeMode) => {
    setEscapeMode(nextMode);
    engineRef.current?.previewEscapeMode(nextMode);
    if (socketRef.current?.connected && roomCodeRef.current) {
      socketRef.current.emit('room:update_settings', { escapeMode: nextMode });
    }
  }, []);

  const handleToggleFillBots = useCallback((nextFill: boolean) => {
    setFillWithBots(nextFill);
    if (socketRef.current?.connected && roomCodeRef.current) {
      socketRef.current.emit('room:update_settings', { fillWithBots: nextFill });
    }
  }, []);

  const handleApplyDailyRun = useCallback(() => {
    const preset = getDailyRunPreset();
    setEscapeMode(preset.escapeMode);
    setRunConfig((prev) => ({
      ...preset.runConfig,
      operatorClass: prev.operatorClass ?? 'engineer',
    }));
    engineRef.current?.previewEscapeMode(preset.escapeMode);
  }, []);

  const launchLocalSimulation = useCallback(
    (
      nextPlayMode: PlayMode,
      nextEscapeMode: EscapeMode,
      nextRoomCode: string | null,
      nextFillBots: boolean,
      humanCount: number,
    ) => {
      setMpModalOpen(false);
      setGenieOpen(false);
      setLoreArchiveOpen(false);
      setLeaderboardOpen(false);
      setCraftingOpen(false);
      setRadioOpen(false);
      setCctvOpen(false);
      setArmoryOpen(false);
      setChatMessages([]);
      engineRef.current?.resetSimulation(
        nextPlayMode,
        nextEscapeMode,
        nextRoomCode,
        nextFillBots,
        humanCount,
        runConfigRef.current,
        careerRef.current.unlockedUpgrades,
      );
      engineRef.current?.setPhase('cutscene');
    },
    [],
  );

  const handleStartMission = useCallback(() => {
    const activePlay = playModeRef.current;
    const activeEscape = escapeModeRef.current;
    const activeFill = fillWithBotsRef.current;
    const activeCode = roomCodeRef.current;

    if (activePlay === 'multiplayer') {
      const socket = ensureSocket();
      if (activeCode && socket.connected) {
        socket.emit('room:start', (resp?: { ok: boolean }) => {
          if (!resp?.ok) {
            launchLocalSimulation(
              'multiplayer',
              activeEscape,
              activeCode,
              activeFill,
              Math.max(1, roomPlayersRef.current.length),
            );
          }
        });
        return;
      }
      // User picked 4P Online and clicked Start Mission without creating a room first — auto-host room
      setMpError(null);
      socket.emit(
        'room:create',
        { playerName: 'Operator-1', escapeMode: activeEscape, fillWithBots: activeFill },
        (resp: { ok: boolean; room?: SerializedRoomPayload; error?: string }) => {
          if (resp?.ok && resp.room) {
            setRoomCode(resp.room.code);
            setRoomPlayers(resp.room.players.map((p) => ({ id: p.id, name: p.name })));
            socket.emit('room:start');
          } else {
            launchLocalSimulation('multiplayer', activeEscape, null, activeFill, 1);
          }
        },
      );
      return;
    }

    launchLocalSimulation(activePlay, activeEscape, null, activeFill, 1);
  }, [ensureSocket, launchLocalSimulation]);

  const handleFinishCutscene = useCallback(() => {
    engineRef.current?.setPhase('playing');
    const hasBots =
      playModeRef.current === 'bots' ||
      (playModeRef.current === 'multiplayer' &&
        fillWithBotsRef.current &&
        roomPlayersRef.current.length < 4);
    if (hasBots) {
      appendChat({
        id: `intro-bot-${Date.now()}`,
        senderId: 'bot_volkov',
        senderName: 'Sgt. Volkov',
        text: 'Power is out across Sector 4. Creatures are hunting the whole squad — stay sharp and command us via chat!',
        channel: 'proximity',
        reception: 'clear',
        distanceMeters: 4,
        isBot: true,
        timestamp: Date.now(),
      });
    }
  }, [appendChat]);

  const handleRestart = useCallback(() => {
    setCraftingOpen(false);
    setRadioOpen(false);
    setCctvOpen(false);
    setChatMessages([]);
    engineRef.current?.resetSimulation(
      playMode,
      escapeMode,
      roomCode,
      fillWithBots,
      Math.max(1, roomPlayers.length),
      runConfig,
      careerRef.current.unlockedUpgrades,
    );
    engineRef.current?.setPhase('playing');
  }, [playMode, escapeMode, roomCode, fillWithBots, roomPlayers.length, runConfig]);

  const handleReturnTitle = useCallback(() => {
    setCraftingOpen(false);
    setRadioOpen(false);
    setCctvOpen(false);
    engineRef.current?.setPhase('title');
  }, []);

  const handleToggleVoice = useCallback(async () => {
    const peerIds = roomPlayersRef.current
      .map((p) => p.id)
      .filter((id) => id !== socketRef.current?.id);
    const res = await voiceRef.current.toggleMicrophone(socketRef.current, peerIds);
    setMicActive(res.active);
    if (res.error) {
      appendChat({
        id: `voice-err-${Date.now()}`,
        senderId: 'system',
        senderName: 'Voice Comms',
        text: res.error,
        channel: 'system',
        timestamp: Date.now(),
      });
    }
  }, [appendChat]);

  const handleSendChat = useCallback(
    (text: string, channel: 'proximity' | 'radio') => {
      if (playMode === 'multiplayer' && socketRef.current?.connected && roomCode) {
        socketRef.current.emit('chat:send', { text, channel });
      } else {
        appendChat({
          id: `local-${Date.now()}`,
          senderId: 'local',
          senderName: 'You',
          text,
          channel,
          reception: 'clear',
          distanceMeters: 0,
          timestamp: Date.now(),
        });
      }
      engineRef.current?.handlePlayerChatCommand(text);
    },
    [playMode, roomCode, appendChat],
  );

  const handleToggleCrafting = useCallback(() => {
    if (craftingOpen) {
      setCraftingOpen(false);
      return;
    }
    if (engineRef.current?.isNearCraftingWorkshop()) {
      setCraftingOpen(true);
    } else {
      engineRef.current?.notifyWorkshopRequired();
    }
  }, [craftingOpen]);

  useEffect(() => {
    if (craftingOpen && hud.phase === 'playing' && !hud.nearCraftingWorkshop) {
      setCraftingOpen(false);
    }
  }, [craftingOpen, hud.phase, hud.nearCraftingWorkshop]);

  // Global keyboard shortcuts: Pause [Esc/P], Workshop [K], Tactical Radar [Tab/M], Mute [U], Voice [N]
  // Note: [C] Crouch Stealth and [V] GP-5 Gas Mask are handled directly by ChernobylEngine.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (hud.phase === 'ending_cutscene' && (e.code === 'Escape' || e.code === 'Space')) {
        e.preventDefault();
        engineRef.current?.skipEndingCutscene();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (leaderboardOpen) {
          setLeaderboardOpen(false);
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (loreArchiveOpen) {
          setLoreArchiveOpen(false);
          return;
        }
        if (craftingOpen) {
          setCraftingOpen(false);
          return;
        }
        if (radioOpen) {
          setRadioOpen(false);
          return;
        }
        if (cctvOpen) {
          setCctvOpen(false);
          return;
        }
        if (armoryOpen) {
          setArmoryOpen(false);
          return;
        }
        if (hud.activeMinigame) {
          engineRef.current?.cancelMinigame();
          return;
        }
        if (hud.phase === 'playing') {
          engineRef.current?.setPhase('paused');
        } else if (hud.phase === 'paused') {
          engineRef.current?.setPhase('playing');
        }
      } else if ((e.code === 'Tab' || e.code === 'KeyM') && hud.phase === 'playing') {
        e.preventDefault();
        setRadarOpen((v) => !v);
      } else if (e.code === 'KeyK' && hud.phase === 'playing') {
        handleToggleCrafting();
      } else if (e.code === 'KeyU' && hud.phase === 'playing') {
        if (engineRef.current) setMuted(engineRef.current.toggleMute());
      } else if (e.code === 'KeyN' && hud.phase === 'playing') {
        e.preventDefault();
        setRadioOpen((v) => !v);
      } else if (e.code === 'KeyY' && hud.phase === 'playing') {
        void handleToggleVoice();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    hud.phase,
    hud.activeMinigame,
    craftingOpen,
    radioOpen,
    cctvOpen,
    armoryOpen,
    settingsOpen,
    loreArchiveOpen,
    leaderboardOpen,
    handleToggleCrafting,
    handleToggleVoice,
  ]);

  const handleCreateRoom = (playerName: string, mode: EscapeMode) => {
    setMpError(null);
    const socket = ensureSocket();
    socket.emit(
      'room:create',
      { playerName, escapeMode: mode, fillWithBots: fillWithBotsRef.current },
      (resp: { ok: boolean; room?: SerializedRoomPayload; error?: string }) => {
        if (!resp.ok || !resp.room) {
          setMpError(resp.error || 'Could not create room.');
          return;
        }
        setPlayMode('multiplayer');
        setEscapeMode(resp.room.escapeMode);
        if (typeof resp.room.fillWithBots === 'boolean') {
          setFillWithBots(resp.room.fillWithBots);
        }
        setRoomCode(resp.room.code);
        setRoomPlayers(resp.room.players.map((p) => ({ id: p.id, name: p.name })));
        engineRef.current?.previewEscapeMode(resp.room.escapeMode);
      },
    );
  };

  const handleJoinRoom = (code: string, playerName: string) => {
    setMpError(null);
    const socket = ensureSocket();
    socket.emit(
      'room:join',
      { code, playerName },
      (resp: { ok: boolean; room?: SerializedRoomPayload; error?: string }) => {
        if (!resp.ok || !resp.room) {
          setMpError(resp.error || 'Room join failed.');
          return;
        }
        setPlayMode('multiplayer');
        setEscapeMode(resp.room.escapeMode);
        if (typeof resp.room.fillWithBots === 'boolean') {
          setFillWithBots(resp.room.fillWithBots);
        }
        setRoomCode(resp.room.code);
        setRoomPlayers(resp.room.players.map((p) => ({ id: p.id, name: p.name })));
        engineRef.current?.previewEscapeMode(resp.room.escapeMode);
        resp.room.players.forEach((p) => {
          if (p.id !== socket.id) engineRef.current?.upsertRemotePlayer(p);
        });
      },
    );
  };

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-[#0b0d0e]"
      data-phase={hud.phase}
      data-play-mode={hud.playMode}
      data-escape-mode={hud.escapeMode}
      data-operator-class={hud.operatorClass}
      data-gas-mask={hud.gasMask.equipped ? '1' : '0'}
      data-crouched={hud.stealth.crouched ? '1' : '0'}
      data-player-x={hud.playerPos.x.toFixed(2)}
      data-player-z={hud.playerPos.z.toFixed(2)}
      data-player-yaw={hud.playerPos.yaw.toFixed(3)}
      data-creature-state={hud.creatureState}
      data-creature-dist={hud.creatureDistance}
      data-ending-kind={hud.endingKind ?? ''}
      data-near-workshop={hud.nearCraftingWorkshop ? '1' : '0'}
      data-workshop-dist={hud.workshopDistanceMeters}
    >
      {/* Isolated WebGL Canvas Mount Container — never re-renders on HUD state changes */}
      <div ref={canvasMountRef} data-testid="three-canvas-mount" className="fixed inset-0 w-full h-full" />

      {hud.phase === 'title' && (
        <TitleScreen
          playMode={playMode}
          escapeMode={escapeMode}
          runConfig={runConfig}
          roomCode={roomCode}
          fillWithBots={fillWithBots}
          connectedCount={roomPlayers.length}
          career={career}
          signedInUser={signedInUser}
          cloudSyncStatus={cloudSyncStatus}
          modalOpen={
            settingsOpen ||
            loreArchiveOpen ||
            leaderboardOpen ||
            armoryOpen ||
            mpModalOpen ||
            genieOpen ||
            mobileEval.shouldShowPrompt
          }
          onSelectPlayMode={handleSelectPlayMode}
          onSelectEscapeMode={handleSelectEscapeMode}
          onChangeRunConfig={setRunConfig}
          onApplyDailyRun={handleApplyDailyRun}
          onStartMission={handleStartMission}
          onSignIn={() => void handleSignInGoogle()}
          onSignOut={() => void handleSignOutGoogle()}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
          onOpenMultiplayer={() => setMpModalOpen(true)}
          onOpenGenieRecon={() => setGenieOpen(true)}
          onOpenLoreArchive={() => setLoreArchiveOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenArmory={() => setArmoryOpen(true)}
        />
      )}

      {hud.phase === 'cutscene' && (
        <IntroCutscene escapeMode={escapeMode} onComplete={handleFinishCutscene} />
      )}

      {hud.phase === 'ending_cutscene' && hud.endingKind && (
        <FinalCutsceneOverlay
          endingKind={hud.endingKind}
          progress={hud.endingCutsceneProgress}
          onSkip={() => engineRef.current?.skipEndingCutscene()}
        />
      )}

      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          muted={muted}
          micActive={micActive}
          radarOpen={radarOpen}
          radioOpen={radioOpen}
          isFullscreen={mobileEnv.isFullscreen}
          isMobileTouch={mobileEval.shouldShowTouchControls}
          reducedFlash={userSettings.reducedFlash}
          chatMessages={chatMessages}
          onToggleCrafting={handleToggleCrafting}
          onToggleRadar={() => setRadarOpen((v) => !v)}
          onToggleRadio={() => setRadioOpen((v) => !v)}
          onToggleCctv={() => setCctvOpen((v) => !v)}
          onToggleDetector={() => engineRef.current?.toggleDetector()}
          onActivateRig={() => engineRef.current?.activateOperatorRig()}
          onUsePsyBlock={() => engineRef.current?.usePsyBlock()}
          onUseMaintenanceKit={() => engineRef.current?.useMaintenanceKit()}
          onToggleArtifact={(id) => engineRef.current?.toggleArtifactBelt(id)}
          onToggleCameraMode={() => engineRef.current?.toggleCameraMode()}
          onToggleVoice={() => void handleToggleVoice()}
          onToggleMute={() => {
            if (engineRef.current) setMuted(engineRef.current.toggleMute());
          }}
          onToggleFullscreen={() => void handleToggleFullscreen()}
          onPause={() => engineRef.current?.setPhase('paused')}
          onUseFirstAid={() => engineRef.current?.useFirstAidKit()}
          onUseAntiRad={() => engineRef.current?.useAntiRadMedicine()}
          onThrowFlare={() => engineRef.current?.throwFlare()}
          onDeployDecoy={() => engineRef.current?.deployAcousticDecoy()}
          onWeldDoor={() => engineRef.current?.weldNearbyDoor()}
          onToggleGasMask={() => engineRef.current?.toggleGasMask()}
          onSwapFilter={() => engineRef.current?.swapGasMaskFilter()}
          onThrowBolt={() => engineRef.current?.throwSteelBolt()}
          onToggleCrouch={() => engineRef.current?.toggleCrouch()}
          onCrankDynamo={() => engineRef.current?.crankDynamoFlashlight()}
          onDropPing={(kind) => engineRef.current?.dropTacticalPing('You', kind)}
          onCompleteMinigame={() => engineRef.current?.completeMinigame()}
          onCancelMinigame={() => engineRef.current?.cancelMinigame()}
          onInteract={() => engineRef.current?.performInteract()}
          onCycleWeather={(w) => engineRef.current?.setWeather(w)}
          onSendChat={handleSendChat}
          onLockPointer={() => engineRef.current?.requestPointerLock()}
          onFireWeapon={() => engineRef.current?.fireEquippedWeapon()}
          onReloadWeapon={() => engineRef.current?.reloadEquippedWeapon()}
          onSelectWeapon={(id) => engineRef.current?.selectFirearm(id)}
        />
      )}

      {hud.phase === 'playing' &&
        mobileEval.shouldShowTouchControls &&
        !craftingOpen &&
        !radioOpen &&
        !settingsOpen &&
        !hud.activeMinigame &&
        !mobileEval.shouldShowPrompt && (
          <MobileTouchControls
            hud={hud}
            onMoveInput={(x, y, sprint) => engineRef.current?.setVirtualMoveInput(x, y, sprint)}
            onLookDelta={(dx, dy) => engineRef.current?.applyTouchLookDelta(dx, dy)}
            onInteract={() => engineRef.current?.performInteract()}
            onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
            onToggleCameraMode={() => engineRef.current?.toggleCameraMode()}
            onUseFirstAid={() => engineRef.current?.useFirstAidKit()}
            onUseAntiRad={() => engineRef.current?.useAntiRadMedicine()}
            onThrowFlare={() => engineRef.current?.throwFlare()}
            onDeployDecoy={() => engineRef.current?.deployAcousticDecoy()}
            onWeldDoor={() => engineRef.current?.weldNearbyDoor()}
            onToggleGasMask={() => engineRef.current?.toggleGasMask()}
            onThrowBolt={() => engineRef.current?.throwSteelBolt()}
            onCrankDynamo={() => engineRef.current?.crankDynamoFlashlight()}
            onDropPing={() => engineRef.current?.dropTacticalPing('You')}
          />
        )}

      {craftingOpen && hud.phase === 'playing' && (
        <CraftingModal
          hud={hud}
          onCraft={(id) => {
            engineRef.current?.craftItem(id);
          }}
          onSetGridPowerMode={(mode) => {
            engineRef.current?.setGridPowerMode(mode);
          }}
          onBenchTuneUp={() => {
            engineRef.current?.workshopBenchTuneUp();
          }}
          onClose={() => setCraftingOpen(false)}
        />
      )}

      {radioOpen && hud.phase === 'playing' && (
        <RadioTunerModal
          radio={hud.radio}
          onSetFrequency={(freq) => engineRef.current?.setRadioFrequency(freq)}
          onScanIntel={() => {
            engineRef.current?.scanRadioIntel();
          }}
          onCallSupplyDrop={() => {
            engineRef.current?.callMi8SupplyDrop();
          }}
          onClose={() => setRadioOpen(false)}
        />
      )}

      {cctvOpen && hud.phase === 'playing' && (
        <CctvTerminalModal
          open={cctvOpen}
          hud={hud}
          onClose={() => setCctvOpen(false)}
          onPulseFloodlights={(camId) => {
            engineRef.current?.pulseCctvFloodlights(camId);
          }}
          onToggleMagLocks={(camId) => {
            engineRef.current?.toggleCctvMagLocks(camId);
          }}
          onThermalPing={(x, z, label) => {
            engineRef.current?.dropCctvThermalPing(x, z, label);
          }}
        />
      )}

      <CareerArmoryModal
        open={armoryOpen}
        credits={career.extractionCredits}
        unlockedUpgrades={career.unlockedUpgrades}
        onPurchase={(upgradeId) => {
          const res = purchaseCareerUpgrade(careerRef.current, upgradeId);
          if (res.ok) {
            const saved = saveCareerProfile(res.nextProfile);
            setCareer(saved);
            engineRef.current?.setUnlockedUpgrades(saved.unlockedUpgrades);
            const cloudUser = signedInUserRef.current;
            if (cloudUser) {
              void pushCareerToCloud(cloudUser.uid, cloudUser.callsign, saved).catch(() => {});
            }
          }
          return { ok: res.ok, message: res.message };
        }}
        onClose={() => setArmoryOpen(false)}
      />

      {mpModalOpen && (
        <MultiplayerModal
          escapeMode={escapeMode}
          fillWithBots={fillWithBots}
          activeRoomCode={roomCode}
          connectedPlayers={roomPlayers}
          error={mpError}
          onSelectEscapeMode={handleSelectEscapeMode}
          onToggleFillBots={handleToggleFillBots}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onLaunchMission={handleStartMission}
          onClose={() => setMpModalOpen(false)}
        />
      )}

      {genieOpen && <GenieReconModal onClose={() => setGenieOpen(false)} />}

      {loreArchiveOpen && (
        <LoreArchiveModal
          unlockedLoreIds={career.unlockedLoreIds}
          onClose={() => setLoreArchiveOpen(false)}
        />
      )}

      {leaderboardOpen && (
        <LeaderboardModal
          signedInUser={signedInUser}
          cloudSyncStatus={cloudSyncStatus}
          onSignIn={() => void handleSignInGoogle()}
          onSignOut={() => void handleSignOutGoogle()}
          onClose={() => setLeaderboardOpen(false)}
        />
      )}

      <PauseAndOutcomeModals
        hud={hud}
        career={career}
        isNewRecord={isNewRecord}
        newlyEarnedBadges={newlyEarnedBadges}
        lastCreditsEarned={lastCreditsEarned}
        onResume={() => engineRef.current?.setPhase('playing')}
        onRestart={handleRestart}
        onReturnTitle={handleReturnTitle}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {settingsOpen && (
        <SettingsModal
          settings={userSettings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {mobileEval.shouldShowPrompt && (
        <MobileFullscreenPrompt
          reason={mobileEval.reason}
          onAcceptedOrSynced={() => syncMobileEnv()}
          onDismiss={() => {
            setMobilePromptDismissed(true);
            syncMobileEnv(true);
          }}
        />
      )}

      <OfflineIndicator />

      {webglContextLost && (
        <div
          role="alert"
          className="fixed inset-0 z-50 bg-[#07090a]/95 flex items-center justify-center p-6"
        >
          <div className="max-w-sm bg-[#111415] border border-[#d49b2a]/60 rounded-sm p-6 text-center space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#f2f4ef]">Restoring Graphics Context</h2>
            <p className="text-xs text-[#b2b8b3]">
              The device GPU paused WebGL rendering. Reload if rendering does not resume automatically.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#d49b2a] hover:bg-[#e5aa36] text-[#0b0d0e] font-bold text-xs rounded-sm cursor-pointer"
            >
              Reload Sector 4
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
