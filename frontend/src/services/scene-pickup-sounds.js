import GameSounds from '../engines/game-sounds.js';
export function createScenePickupSounds() {
  const sounds = GameSounds.create();
  return {
    update(snapshot, connected, scope = 'lobby') {
      if (!connected) {
        sounds.disconnect();
        return;
      }
      const live = sounds.update(
        { code: (snapshot?.selfId || '') + ':' + scope, version: snapshot?.serverNow || 0 },
        { connected },
      );
      const last = snapshot?.visitors.find((v) => v.id === snapshot.selfId)?.pickupEffects?.last;
      const age = snapshot?.serverNow - last?.at;
      if (last && age >= 0 && age <= 750)
        sounds.play('combat-pickup', snapshot.selfId + ':' + last.id, { live, quiet: true });
    },
    destroy: () => sounds.destroy(),
  };
}
