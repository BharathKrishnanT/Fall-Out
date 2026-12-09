import { applyRadialDeadzone } from './settings';

/**
 * Pure Web Gamepad API mapping & edge-triggered action parser for Xbox / PlayStation controllers.
 * Standard Gamepad Mapping:
 *  Axes: 0=LS_X, 1=LS_Y, 2=RS_X, 3=RS_Y
 *  Buttons:
 *    0 = A / Cross        -> Interact / Board ([E])
 *    1 = B / Circle       -> Toggle 1P/3P Camera ([T])
 *    2 = X / Square       -> Throw Flare ([3])
 *    3 = Y / Triangle     -> Flashlight ([F])
 *    4 = LB / L1          -> First-Aid ([1])
 *    5 = RB / R1          -> Anti-Rad ([2])
 *    6 = LT / L2          -> Sprint (held)
 *    7 = RT / R2          -> Interact alt / Weld Door
 *    8 = View / Share     -> Toggle Radar ([Tab])
 *    9 = Menu / Options   -> Pause (Escape)
 *   10 = L3               -> Sprint (held)
 *   12 = D-Pad Up         -> Deploy Acoustic Decoy ([4])
 *   13 = D-Pad Down       -> Weld Closed Door ([5])
 *   14 = D-Pad Left       -> Toggle Radar ([Tab])
 *   15 = D-Pad Right      -> Open Crafting Workshop ([C])
 */

export interface GamepadLike {
  connected: boolean;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

export interface GamepadInputFrame {
  connected: boolean;
  moveForward: number; // -1..1 (+1 forward)
  moveStrafe: number; // -1..1 (+1 right)
  lookDeltaX: number; // yaw velocity (-1..1 scaled)
  lookDeltaY: number; // pitch velocity (-1..1 scaled)
  sprint: boolean;
  justPressed: {
    interact: boolean;
    toggleCamera: boolean;
    throwFlare: boolean;
    toggleFlashlight: boolean;
    useFirstAid: boolean;
    useAntiRad: boolean;
    deployDecoy: boolean;
    weldDoor: boolean;
    toggleRadar: boolean;
    openWorkshop: boolean;
    pause: boolean;
  };
  nextButtons: boolean[];
}

function isBtnDown(pad: GamepadLike, index: number): boolean {
  const b = pad.buttons[index];
  if (!b) return false;
  return Boolean(b.pressed || b.value > 0.5);
}

export function pollGamepadInput(
  pad: GamepadLike | null | undefined,
  prevButtons: readonly boolean[],
  lookSensitivity = 1.0,
  invertY = false,
): GamepadInputFrame {
  const emptyActions = {
    interact: false,
    toggleCamera: false,
    throwFlare: false,
    toggleFlashlight: false,
    useFirstAid: false,
    useAntiRad: false,
    deployDecoy: false,
    weldDoor: false,
    toggleRadar: false,
    openWorkshop: false,
    pause: false,
  };

  if (!pad || !pad.connected) {
    return {
      connected: false,
      moveForward: 0,
      moveStrafe: 0,
      lookDeltaX: 0,
      lookDeltaY: 0,
      sprint: false,
      justPressed: emptyActions,
      nextButtons: [],
    };
  }

  const ls = applyRadialDeadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, 0.16, 1.35);
  const rs = applyRadialDeadzone(pad.axes[2] ?? 0, pad.axes[3] ?? 0, 0.16, 1.5);

  const count = Math.max(16, pad.buttons.length);
  const nextButtons: boolean[] = new Array(count);
  for (let i = 0; i < count; i++) {
    nextButtons[i] = isBtnDown(pad, i);
  }

  const edge = (idx: number): boolean => Boolean(nextButtons[idx] && !prevButtons[idx]);

  const sprint = Boolean(nextButtons[10] || nextButtons[6]);
  const sens = Math.max(0.3, Math.min(2.5, lookSensitivity));

  return {
    connected: true,
    moveForward: -ls.y, // pushing stick up (-1) means move forward (+1)
    moveStrafe: ls.x,
    lookDeltaX: rs.x * sens,
    lookDeltaY: (invertY ? -rs.y : rs.y) * sens,
    sprint,
    justPressed: {
      interact: edge(0),
      toggleCamera: edge(1),
      throwFlare: edge(2),
      toggleFlashlight: edge(3),
      useFirstAid: edge(4),
      useAntiRad: edge(5),
      deployDecoy: edge(12),
      weldDoor: edge(13) || edge(7),
      toggleRadar: edge(8) || edge(14),
      openWorkshop: edge(15),
      pause: edge(9),
    },
    nextButtons,
  };
}
