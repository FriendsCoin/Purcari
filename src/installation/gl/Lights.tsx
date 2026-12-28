import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { DirectionalLight, HemisphereLight, Object3D } from 'three';
import { MODEL } from '../layouts';
import { underSky, type World } from '../world';

/** Half-width of ground the shadow map has to cover, by stage. */
const REACH = { valley: 66, model: 15 };

/**
 * One key — sun, then moon — and the sky as fill. Both read the world's hour.
 * Only the valley and its model are lit live; the estate carries its light with it.
 */
export function Lights({ world, shadows }: { world: World; shadows: number }) {
  const rig = useMemo(() => {
    const root = new Object3D();
    const key = new DirectionalLight();
    key.castShadow = shadows > 0;
    key.shadow.mapSize.set(shadows || 64, shadows || 64);
    Object.assign(key.shadow.camera, { left: -66, right: 66, top: 66, bottom: -66 });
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
    // Until the model is cut out of it, the whole valley still needs its shadows.
    const near = world.stage === 'model' && world.disc < 45;
    const scope = near ? 'model' : world.stage === 'model' ? 'cutting' : world.stage;
    if (rig.stage !== scope) rig.fresh = 12;
    gl.shadowMap.autoUpdate = false;
    if (
      rig.fresh > 0 ||
      Math.abs(world.hour - rig.hour) > (world.stage === 'model' ? 0.04 : 0.004)
    ) {
      gl.shadowMap.needsUpdate = true;
      rig.hour = world.hour;
      rig.fresh -= 1;
    }
    if (rig.stage !== scope) {
      rig.stage = scope;
      const reach =
        scope === 'cutting' ? REACH.valley * MODEL.scale : near ? REACH.model : REACH.valley;
      const c = key.shadow.camera;
      Object.assign(c, { left: -reach, right: reach, top: reach, bottom: -reach });
      c.updateProjectionMatrix();
      key.shadow.normalBias = 0.12 * (reach / REACH.valley);
      key.visible = world.stage === 'valley' || world.stage === 'model';
      fill.visible = key.visible;
    }
    key.position.copy(world.key).multiplyScalar(150);
    key.color.copy(world.sky.light);
    // The model floats in the dark, where full daylight would only bleach it.
    const under = underSky(world);
    key.intensity = world.sky.power * 1.72 * under.key;
    fill.color.copy(world.sky.mid).lerp(world.sky.zenith, 0.3);
    fill.groundColor.copy(world.sky.horizon).multiplyScalar(0.35);
    fill.intensity = world.sky.ambient * 3.9 * under.fill;
  });

  return <primitive object={rig.root} />;
}
