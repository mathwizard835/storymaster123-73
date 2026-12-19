// Pure rules for where a child is in a story, so they can be tested.
import type { Scene } from "./story";

/** A scene is the ending when it is marked as the end or offers no choices. */
export const isEndingScene = (scene: Pick<Scene, "end" | "choices"> | null | undefined): boolean =>
  !!scene && (scene.end === true || !scene.choices?.length);

/** The saved position, kept inside the list (index 0 is a real position, not "missing"). */
export const resolveSceneIndex = (currentSceneIndex: number | null | undefined, sceneCount: number): number => {
  const last = Math.max(0, sceneCount - 1);
  if (typeof currentSceneIndex !== "number" || !Number.isFinite(currentSceneIndex)) return last;
  return Math.min(Math.max(0, Math.floor(currentSceneIndex)), last);
};

/**
 * Add the next scene after the one being read. If the child went back first,
 * the scenes from the abandoned path are dropped so the story stays one line.
 */
export const appendSceneAt = <T>(scenes: T[], currentIndex: number, next: T): T[] =>
  [...scenes.slice(0, resolveSceneIndex(currentIndex, scenes.length) + 1), next];
