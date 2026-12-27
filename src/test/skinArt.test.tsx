import { describe, expect, it } from "vitest";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SKIN_DEFINITIONS } from "@/lib/skinUnlockSystem";
import { NAVI_CHARACTER_REGISTRY } from "@/components/navi-characters";
import { skinSprite } from "@/components/SkinArt";

const files = import.meta.glob<{ default: FC<{ size: number; animated: boolean }> }>("../components/navi-characters/*Navi.tsx", { eager: true });

describe("skin art", () => {
  it("every skin has an animated version", () => {
    expect(SKIN_DEFINITIONS.filter((s) => !skinSprite(s.name)).map((s) => s.name)).toEqual([]);
  });

  it("every animated version draws", () => {
    expect(Object.keys(files).length).toBe(Object.keys(NAVI_CHARACTER_REGISTRY).length);
    for (const [path, mod] of Object.entries(files)) {
      expect(renderToStaticMarkup(createElement(mod.default, { size: 80, animated: true })), path).toContain("<svg");
    }
  });
});
