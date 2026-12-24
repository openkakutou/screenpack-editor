import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Model } from "../wasm/types.ts";
import {
  type ScreenpackDocument,
  getScreenpackDocument,
  hasUnsavedScreenpackChanges,
  markScreenpackSaved,
  notifyScreenpackDocumentChanged,
  onScreenpackDocumentChange,
  resetScreenpackDocumentForTests,
  setScreenpackDocument,
} from "./screenpack-document-store.ts";

function document_(): ScreenpackDocument {
  const model: Model = {
    name: "Mine",
    fonts: {},
    screens: { title: { logo: { offset: [0, 14] } } },
  };
  return { name: "Mine", files: {}, model, fromDefault: [], origin: "folder" };
}

beforeEach(() => resetScreenpackDocumentForTests());

describe("the document store", () => {
  it("holds no document before one is set", () => {
    expect(getScreenpackDocument()).toBeNull();
    expect(hasUnsavedScreenpackChanges()).toBe(false);
  });

  it("is clean when set, dirty once the model differs, clean again when the edit is reverted", () => {
    const doc = document_();
    setScreenpackDocument(doc);
    expect(hasUnsavedScreenpackChanges()).toBe(false);

    (doc.model.screens.title?.logo as { offset: number[] }).offset = [0, 20];
    expect(hasUnsavedScreenpackChanges()).toBe(true);

    (doc.model.screens.title?.logo as { offset: number[] }).offset = [0, 14];
    expect(hasUnsavedScreenpackChanges()).toBe(false);
  });

  it("is clean after a save, whatever was edited before it", () => {
    const doc = document_();
    setScreenpackDocument(doc);
    doc.model.name = "Other";

    markScreenpackSaved();

    expect(hasUnsavedScreenpackChanges()).toBe(false);
  });

  it("tells its listeners when the document is replaced or edited, until they stop", () => {
    const listener = vi.fn();
    const stop = onScreenpackDocumentChange(listener);

    setScreenpackDocument(document_());
    notifyScreenpackDocumentChanged();
    stop();
    notifyScreenpackDocumentChanged();

    expect(listener).toHaveBeenCalledTimes(2);
  });
});
