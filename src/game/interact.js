import { createInteractPrompt, INTERACT_RANGE } from '../ui/interactPrompt.js';
import { nearestActionTarget, activateTarget } from '../systems/interactables.js';
import { cueInteract } from '../systems/sfx.js';
import { ACTIONS, actionForTarget } from '../systems/playerActions.js';
import { interactionAnchor } from '../systems/interactAnchor.js';
import { createApproach, hasMoveInput, pathIsClear } from '../systems/approach.js';

/** Seconds the head keeps looking at what you just used (third person). */
const FOCUS_SECONDS = 1.8;

/**
 * E / tapping the prompt: works on the car or seat you are in, else the
 * nearest door or interactable in reach (not through walls). Returns the
 * on-screen prompt so the loop and the Start button can refresh it.
 *
 * On foot, using something from a little way off first steps up to it
 * (systems/approach.js), then the hand reaches for the real handle or button
 * (systems/interactAnchor.js) and the head looks at it. Each part follows the
 * Settings > Character switches.
 */
export function setupInteract(g) {
  const { mode, scene, player } = g;

  /** What E / the prompt acts on. */
  function currentTarget() {
    if (mode.driving()) return g.car.object;
    if (mode.sitting()) return g.sitter.object();
    const aim = player && player.rotation ? { yaw: player.rotation.y, pitch: player.rotation.x || 0 } : {};
    return nearestActionTarget(scene, player.position, INTERACT_RANGE, aim)
      ?? (g.needs.isDevelopmentMode()
        ? nearestActionTarget(scene, player.position, 12, { development: true, ...aim })
        : null);
  }

  const prompt = createInteractPrompt({
    isMobile: g.isMobile,
    isStarted: () => mode.started(),
    isInventoryOpen: () => mode.uiBlocked(),
    getTarget: () => currentTarget(),
    player,
    range: INTERACT_RANGE
  });

  const prefs = () => (g.settings && typeof g.settings.get === 'function' ? g.settings.get().character : null) || {};
  const onFoot = () => !mode.driving() && !mode.sitting();
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  const approach = createApproach({
    player,
    canContinue: () => mode.canAct() && !mode.menuOpen() && onFoot() && !g.cutscene?.isActive?.()
  });
  g.approach = approach;

  /** The head's focus while using something: { look: {x,y,z}, until: seconds }. */
  function focusOn(anchor) {
    if (!anchor || !anchor.look) return;
    g.interactFocus = { look: { x: anchor.look.x, y: anchor.look.y, z: anchor.look.z }, until: now() + FOCUS_SECONDS };
  }

  /** Is this still there to use (not picked up, hidden or switched off meanwhile)? */
  function stillUsable(target) {
    if (!target || !mode.canAct() || mode.menuOpen() || g.cutscene?.isActive?.()) return false;
    const ud = target.userData || {};
    if (target.visible === false || ud.picked || ud.disabled) return false;
    const list = scene.userData && scene.userData.interactables;
    const entry = Array.isArray(list) ? list.find((e) => e && e.object === target) : null;
    if (entry && typeof entry.enabled === 'function' && !entry.enabled()) return false;
    return true;
  }

  function use(target) {
    const ud = target.userData || {};
    const anchor = onFoot() ? interactionAnchor(target, player.position, { scene }) : null;
    if (anchor) focusOn(anchor);
    const before = {
      picked: !!ud.picked,
      letterTaken: !!(ud.mail && ud.mail.letterTaken)
    };
    const toast = (msg) => g.hud.toast(msg);
    // Hands: what this target does (door, mailbox, button…), decided before it changes state.
    const planned = onFoot() ? actionForTarget(target) : null;
    const actionBefore = g.actions ? g.actions.current : null;
    const result = activateTarget(target, {
      inventory: g.inventory,
      scene,
      player,
      sfx: g.sfx,
      money: g.money,
      needs: g.needs,
      toast,
      sleep: () => g.sleeper.start(),
      work: (jobId) => g.worker.start(typeof jobId === 'string' ? { jobId } : {}),
      cook: () => (g.cookingMenu
        ? g.cookingMenu.open()
        : g.skills.cook({ clock: g.clock, needs: g.needs, sfx: g.sfx, inventory: g.inventory, toast })),
      sit: g.sitter,
      dialogue: g.dialogue,
      talk: (def) => (g.cutscene ? g.cutscene.talkWithIntro(def.id) : g.dialogue.open(def.id))
    });
    // A target can name its own animation by returning it (laundromat steps do).
    const action = typeof result === 'string' && ACTIONS[result] ? result : ((result || ud.isDoor) ? planned : null);
    // Something already started its own animation (a job, sitting down): leave it.
    const started = g.actions && g.actions.current && g.actions.current !== actionBefore;
    const reach = anchor && prefs().handReach !== false ? anchor.hand : null;
    if (action && g.actions && !started) g.actions.play(action, reach ? { reach } : {});
    if (anchor && onFoot() && g.playerBody?.faceTarget) g.playerBody.faceTarget(anchor.look.x, anchor.look.z);
    cueInteract(g.sfx, target, before);
    prompt.update();
    if (!mode.busy()) g.save();
  }

  window.addEventListener('interact', () => {
    if (!mode.canAct() || mode.menuOpen() || g.cutscene?.isActive?.()) return;
    // Already stepping up to something: that press is still on its way.
    if (approach.isActive()) return;
    const target = currentTarget();
    if (!target) return;
    if (onFoot() && prefs().walkUp !== false && !hasMoveInput(player) && !player.fly) {
      const anchor = interactionAnchor(target, player.position, { scene });
      if (anchor.stand && pathIsClear(scene.userData.colliders, player.position, anchor.stand, player.radius)) {
        focusOn(anchor);
        approach.start(anchor.stand, { onArrive: () => { if (stillUsable(target)) use(target); } });
        return;
      }
    }
    use(target);
  });

  return { prompt, currentTarget, approach };
}
