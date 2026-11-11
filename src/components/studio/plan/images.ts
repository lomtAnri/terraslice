"use client";

/** Decoded pictures of plan.assets by asset id, shared by the studio (which loads them) and the canvas (which draws them). */
export type PlanImage = CanvasImageSource & { width: number; height: number };
const IMAGES = new Map<string, PlanImage>();

export const planImages = {
  set(id: string, img: PlanImage) { IMAGES.set(id, img); },
  get(id: string) { return IMAGES.get(id); },
  delete(id: string) { const i = IMAGES.get(id) as { close?: () => void } | undefined; i?.close?.(); IMAGES.delete(id); },
  has(id: string) { return IMAGES.has(id); },
};
