import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { DirectionalLight, HemisphereLight, Object3D } from 'three';
import type { World } from '../world';

const REACH = 66;

/**
 * One key — sun, then moon — and the sky as fill. Both read the world's hour.
 * Only the valley is lit live; the estate carries its light with it.
 */
export function Lights({ world, shadows }: { world: World; shadows: number }) {
  const rig = useMemo(() => {
    const root = new Object3D();
    const key = new DirectionalLight();
    key.castShadow = shadows > 0;
    key.shadow.mapSize.set(shadows || 64, shadows || 64);
    Object.assign(key.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH });
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 320;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.12;
    const fill = new HemisphereLight();
    root.add(key as never, key.target, fill as never);
    return { root, key, fill, stage: '', hour: -1, fresh: 0 };
  }, [shadows]);

  useEffect(() => () => rig.key.dispose(), [rig]);

  useFrame(({ gl }) => {
    const { key, fill } = rig;
    // Only the hour moves a shadow, so a held act does not pay for them.
    if (rig.stage !== world.stage) rig.fresh = 12;
    gl.shadowMap.autoUpdate = false;
    if (rig.fresh > 0 || Math.abs(world.hour - rig.hour) > 0.004) {
      gl.shadowMap.needsUpdate = true;
      rig.hour = world.hour;
      rig.fresh -= 1;
    }
    if (rig.stage !== world.stage) {
      rig.stage = world.stage;
      key.visible = world.stage === 'valley';
      fill.visible = world.stage === 'valley';
    }
    key.position.copy(world.key).multiplyScalar(150);
    key.color.copy(world.sky.light);
    key.intensity = world.sky.power * 1.72;
    fill.color.copy(world.sky.mid).lerp(world.sky.zenith, 0.3);
    fill.groundColor.copy(world.sky.horizon).multiplyScalar(0.35);
    fill.intensity = world.sky.ambient * 3.9;
  });

  return <primitive object={rig.root} />;
}
