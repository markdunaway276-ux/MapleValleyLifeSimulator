import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';

register(new URL('./helpers/threeHook.mjs', import.meta.url));
const THREE = await import('three');
const { createDayOne } = await import('../src/game/dayOne.js');

function setup(dayOne) {
  let time = 10;
  const ink = new Proxy({}, { get: () => () => {} });
  class Element extends EventTarget {
    constructor() {
      super();
      this.children = [];
      this.classList = { add() {}, toggle() {} };
    }
    append(...children) { this.children.push(...children); }
    appendChild(child) { this.append(child); }
    replaceChildren(...children) { this.children = children; }
    setAttribute() {}
    querySelector() { return new Element(); }
    getContext() { return ink; }
    click() { this.dispatchEvent(new Event('click')); }
  }
  globalThis.window = new EventTarget();
  window.setTimeout = () => {};
  globalThis.document = { body: new Element(), createElement: () => new Element() };
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.performance = { now: () => time };
  const scene = new THREE.Scene();
  const car = new THREE.Group();
  car.userData.size = { width: 5 };
  car.userData.pickupCargo = new THREE.Group();
  car.add(car.userData.pickupCargo);
  scene.add(car);
  scene.userData.cornerShop = new THREE.Group();
  const messages = new Map();
  const story = { calls: 0, onNoteFound() { this.calls++; } };
  const rewards = { money: 0, energy: 0 };
  const game = {
    scene, camera: new THREE.PerspectiveCamera(), car: { object: car },
    player: { position: new THREE.Vector3() },
    mode: { started: () => true, driving: () => false, menuOpen: () => false },
    phone: { isOpen: () => false },
    actions: { play() {}, setCarry(item) { this.carrying = item; } },
    minimap: { getWaypointId() { return this.waypoint?.id ?? ''; }, setWaypoint(next) { this.waypoint = next; } },
    inbox: { add(message) { messages.set(message.id, message); } },
    storyQuest: story,
    money: { add(value) { rewards.money += value; } },
    needs: { add(_id, value) { rewards.energy += value; } },
    save() {}
  };
  const opening = createDayOne(game, { dayOne }, () => {});
  opening.start();
  function spot(id) { return scene.userData.interactables.find(entry => entry.id === 'day-one-' + id); }
  function use(id) {
    const entry = spot(id);
    assert.ok(entry.enabled(), id + ' should be available');
    return entry.object.userData.interact({});
  }
  function press(code) {
    window.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  }
  function finishBox() {
    use('pile');
    time += 2500;
    opening.update();
  }
  return { opening, game, messages, story, rewards, spot, use, press, finishBox };
}

test('one box opens the evening choices, and the park clue persists after dismissing the tutorial', () => {
  const first = setup({ revised: true, doorUnlocked: true, stage: 'unpack', pile: 1 });
  assert.equal(first.game.car.object.userData.pickupCargo.children.filter(box => box.visible).length, 2);
  first.finishBox();
  assert.equal(first.opening.stage, 'evening');
  first.press('Digit3');
  assert.equal(first.opening.serialize().keepsake, 'plant');
  first.press('Digit2');
  first.opening.update();
  assert.equal(first.game.minimap.getWaypointId(), 'day-one-drawer');
  assert.equal(first.spot('bridge').enabled(), false);
  first.use('drawer');
  first.press('KeyX');
  assert.equal(first.opening.stage, 'evening');
  first.opening.update();
  assert.equal(first.game.minimap.getWaypointId(), 'day-one-bridge');
  first.use('bridge');
  first.use('bridge');
  assert.equal(first.story.calls, 1);
  assert.match(first.messages.get('brass-leaf').body, /East Creek Survey/);
  first.press('KeyX');
  const restored = setup(first.opening.serialize());
  assert.equal(restored.opening.stage, 'done');
  assert.equal(restored.opening.serialize().keepsake, 'plant');
  assert.equal(restored.opening.serialize().eveningDone, true);
  assert.equal(restored.spot('bridge').enabled(), true);
  assert.equal(restored.opening.pickupHasMovingBoxes(), true);
  restored.game.player.position.set(-3, 1.6, 0);
  restored.use('trunk');
  restored.use('pile');
  restored.finishBox();
  assert.equal(restored.opening.serialize().unpacked, 2);
});

test('market credit and the home lamp complete their evening paths once', () => {
  const market = setup({ revised: true, doorUnlocked: true, stage: 'evening', unpacked: 1, keepsake: 'mug', evening: 'market' });
  const credit = market.opening.pagesFor('vince')[0].action;
  assert.equal(credit.run(), true);
  assert.equal(credit.run(), false);
  assert.equal(market.rewards.money, 5);
  const home = setup({ revised: true, doorUnlocked: true, stage: 'evening', unpacked: 1, keepsake: 'lamp', evening: 'home' });
  home.use('lamp');
  home.use('lamp');
  home.use('lamp');
  assert.equal(home.rewards.energy, 5);
  assert.equal(home.opening.serialize().eveningDone, true);
  assert.equal(home.opening.serialize().lampOn, true);
});

test('existing saves keep their original moving-day tasks', () => {
  const old = setup({ doorUnlocked: true, stage: 'unpack', pile: 2 });
  old.finishBox();
  assert.equal(old.opening.stage, 'unpack');
  assert.equal(old.spot('drawer'), undefined);
  assert.equal(old.opening.serialize().revised, undefined);
});
