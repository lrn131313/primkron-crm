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
 * react-moveable wrapper for one selected signature box (Slice 1).
 *
 * The box is positioned PURELY via `transform: translate(x,y) rotate(r)` with
 * a fixed `left:0; top:0` base — react-moveable's native model, so its control
 * box and the target never desync (mixing left/top with transform makes the
 * handles drift away from the box). react-moveable mutates the transform LIVE
 * during a gesture (60 fps, no React re-render); a single committed placement
 * is written back on gesture END (one editor transaction per gesture).
 */

interface SignatureManipulatorProps {
  target: HTMLElement;
  placement: DealerSignaturePlacement;
  frame: PageFrame;
  lockAspect: boolean;
  onCommit: (placement: DealerSignaturePlacement) => void;
  /**
   * Fires on every gesture tick with the LIVE pixel box + rotation, so
   * overlay siblings positioned from committed attrs (the × / ✓ buttons)
   * can follow the box during a drag instead of snapping only on release.
   */
  onLive?: (box: PxBox, rotate: number) => void;
}

interface LiveFrame {
  /** Absolute translate (= the box's top-left position in overlay px). */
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
  onLive,
}: SignatureManipulatorProps) {
  const moveableRef = useRef<Moveable>(null);

  const liveRef = useRef<LiveFrame>(
    toLive(placementToPxBox(placement, frame), placement.rotationDeg)
  );

  // Re-sync the live frame AND react-moveable's cached rect whenever the
  // committed placement / page frame changes (post-commit re-render, reflow,
  // window resize) — otherwise the control box keeps the stale rect.
  useEffect(() => {
    liveRef.current = toLive(placementToPxBox(placement, frame), placement.rotationDeg);
    moveableRef.current?.updateRect();
  }, [placement, frame]);

  const apply = () => {
    const live = liveRef.current;
    target.style.transform = `translate(${live.translate[0]}px, ${live.translate[1]}px) rotate(${live.rotate}deg)`;
    onLive?.(
      { left: live.translate[0], top: live.translate[1], width: live.width, height: live.height },
      live.rotate
    );
  };

  const commit = () => {
    const live = liveRef.current;
    const box: PxBox = {
      left: live.translate[0],
      top: live.translate[1],
      width: live.width,
      height: live.height,
    };
    onCommit(pxBoxToPlacement(box, frame, live.rotate));
  };

  return (
    <Moveable
      ref={moveableRef}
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

function toLive(box: PxBox, rotate: number): LiveFrame {
  return { translate: [box.left, box.top], width: box.width, height: box.height, rotate };
}
