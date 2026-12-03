"use client";

import React, { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const emptySubscribe = () => () => {};

/**
 * Renders overlays directly under document.body so fixed backdrops dim and block
 * the full viewport (sidebar, top header, and search bar) above all local stacking contexts.
 */
export default function ModalPortal({
  children,
}: {
  children: React.ReactNode;
}) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!isClient) return null;
  return createPortal(children, document.body);
}
