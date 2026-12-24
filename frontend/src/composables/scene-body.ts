import { onBeforeMount, onUnmounted, watch } from 'vue';

// The page header and body colours depend on the scene behind them. Reading it
// through `body:has(.lobby-backdrop…)` made every inserted effect node recheck
// the whole page's styles (#496), so scene owners mark the body instead.
type SceneMarks = {
  sceneMounted?: string;
  sceneBackground?: string;
  roomBackground?: string;
};
const keys = ['sceneMounted', 'sceneBackground', 'roomBackground'] as const;
const owners: { marks: SceneMarks }[] = [];
function apply() {
  const marks: SceneMarks = Object.assign({}, ...owners.map((owner) => owner.marks));
  for (const key of keys) {
    const value = marks[key];
    if (value === undefined) delete document.body.dataset[key];
    else if (document.body.dataset[key] !== value) document.body.dataset[key] = value;
  }
}
export function useSceneBody(read: () => SceneMarks): void {
  const owner = { marks: {} as SceneMarks };
  onBeforeMount(() => {
    owners.push(owner);
    watch(
      read,
      (marks) => {
        owner.marks = marks;
        apply();
      },
      { immediate: true },
    );
  });
  onUnmounted(() => {
    const index = owners.indexOf(owner);
    if (index >= 0) owners.splice(index, 1);
    apply();
  });
}
