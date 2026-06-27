import { useEffect, useRef } from 'react';
import Moveable from 'react-moveable';
import type { DealerSignaturePlacement } from './dealerSignatureNode';
import {
  type PageFrame,
  type PxBox,
  placementToPxBox,
  pxBoxToPlacement,
} from './signatureGeometry';

/**
 * react-moveable wrapper for one selected signature box (Slice 1). Controlled
 * via the canonical "frame" recipe: react-moveable mutates the target's
 * transform/size LIVE during a gesture (60 fps, no React re-render), and a
 * single committed placement is written back on gesture END — so the editor
 * only persists one `updateDealerSignaturePlacement` transaction per gesture.
 *
 * The box is positioned by the NodeView via left/top/width/height (px) plus
 * `transform: rotate(deg)`; this layer adds a translate on top during drag and
 * derives the final %-placement from base box + translate on release.
 */

interface SignatureManipulatorProps {
  target: HTMLElement;
  placement: DealerSignaturePlacement;
  frame: PageFrame;
  lockAspect: boolean;
  onCommit: (placement: DealerSignaturePlacement) => void;
}

interface LiveFrame {
  translate: [number, number];
  width: number;
  height: number;
  rotate: number;
}

export function SignatureManipulator({
  target,
  placement,
  frame,
  lockAspect,
  onCommit,
}: SignatureManipulatorProps) {
  // The box's base pixel position (left/top/width/height) for the CURRENT
  // committed placement — translate is measured relative to this.
  const baseRef = useRef<PxBox>(placementToPxBox(placement, frame));
  baseRef.current = placementToPxBox(placement, frame);

  const liveRef = useRef<LiveFrame>({
    translate: [0, 0],
    width: baseRef.current.width,
    height: baseRef.current.height,
    rotate: placement.rotationDeg,
  });

  // Reset the live frame whenever the committed placement / frame changes
  // (post-commit re-render, or a reflow that moved the page).
  useEffect(() => {
    liveRef.current = {
      translate: [0, 0],
      width: baseRef.current.width,
      height: baseRef.current.height,
      rotate: placement.rotationDeg,
    };
  }, [placement, frame]);

  const apply = () => {
    const { translate, rotate } = liveRef.current;
    target.style.transform = `translate(${translate[0]}px, ${translate[1]}px) rotate(${rotate}deg)`;
  };

  const commit = () => {
    const base = baseRef.current;
    const live = liveRef.current;
    const box: PxBox = {
      left: base.left + live.translate[0],
      top: base.top + live.translate[1],
      width: live.width,
      height: live.height,
    };
    onCommit(pxBoxToPlacement(box, frame, live.rotate));
  };

  return (
    <Moveable
      target={target}
      draggable
      resizable
      rotatable
      keepRatio={lockAspect}
      origin={false}
      rotationPosition="top"
      throttleDrag={0}
      throttleResize={0}
      throttleRotate={0}
      onDragStart={({ set }) => set(liveRef.current.translate)}
      onDrag={({ beforeTranslate }) => {
        liveRef.current.translate = [beforeTranslate[0], beforeTranslate[1]];
        apply();
      }}
      onDragEnd={commit}
      onResizeStart={({ setOrigin, dragStart }) => {
        setOrigin(['%', '%']);
        if (dragStart) dragStart.set(liveRef.current.translate);
      }}
      onResize={({ width, height, drag }) => {
        liveRef.current.width = width;
        liveRef.current.height = height;
        liveRef.current.translate = [drag.beforeTranslate[0], drag.beforeTranslate[1]];
        target.style.width = `${width}px`;
        target.style.height = `${height}px`;
        apply();
      }}
      onResizeEnd={commit}
      onRotateStart={({ set }) => set(liveRef.current.rotate)}
      onRotate={({ beforeRotation }) => {
        liveRef.current.rotate = beforeRotation;
        apply();
      }}
      onRotateEnd={commit}
    />
  );
}
