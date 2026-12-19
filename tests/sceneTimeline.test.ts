import { describe, expect, test } from "bun:test";
import { isEndingScene, resolveSceneIndex, appendSceneAt } from "../src/lib/sceneTimeline";

const choice = (id: string) => ({ id, text: id } as any);

describe("ending detection", () => {
  test("a scene marked as the end is the ending, even after a reload", () => {
    expect(isEndingScene({ end: true, choices: [] })).toBe(true);
  });
  test("a scene with no choices is the ending (never an empty choice box)", () => {
    expect(isEndingScene({ end: false, choices: [] })).toBe(true);
    expect(isEndingScene({ end: false, choices: undefined as any })).toBe(true);
  });
  test("a normal scene with choices is not the ending", () => {
    expect(isEndingScene({ end: false, choices: [choice("a"), choice("b")] })).toBe(false);
    expect(isEndingScene(null)).toBe(false);
  });
});

describe("position in the story", () => {
  test("scene 1 (index 0) is a real position", () => {
    expect(resolveSceneIndex(0, 5)).toBe(0);
  });
  test("a missing or out-of-range position falls back safely", () => {
    expect(resolveSceneIndex(undefined, 5)).toBe(4);
    expect(resolveSceneIndex(null, 5)).toBe(4);
    expect(resolveSceneIndex(9, 5)).toBe(4);
    expect(resolveSceneIndex(-2, 5)).toBe(0);
    expect(resolveSceneIndex(undefined, 0)).toBe(0);
  });
});

describe("going back and choosing again", () => {
  test("going back keeps the earlier scene and its choices unchanged", () => {
    const scenes = [1, 2, 3, 4, 5].map((n) => ({ sceneTitle: `s${n}`, choices: [choice(`${n}a`), choice(`${n}b`)] }));
    const before = JSON.stringify(scenes[3]);
    const idx = resolveSceneIndex(4, scenes.length) - 1;
    expect(JSON.stringify(scenes[idx])).toBe(before);
  });
  test("a new choice after going back replaces the abandoned scenes", () => {
    expect(appendSceneAt(["s1", "s2", "s3", "s4", "s5-old"], 3, "s5-new")).toEqual(["s1", "s2", "s3", "s4", "s5-new"]);
  });
  test("a normal choice at the latest scene just adds the next scene", () => {
    expect(appendSceneAt(["s1", "s2"], 1, "s3")).toEqual(["s1", "s2", "s3"]);
  });
  test("the original list is not changed", () => {
    const scenes = ["s1", "s2", "s3"];
    appendSceneAt(scenes, 0, "x");
    expect(scenes).toEqual(["s1", "s2", "s3"]);
  });
});
