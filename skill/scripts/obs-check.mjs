// Diagnostic: connect to OBS and print the settings that matter for recording.
import { loadEnv } from './env.mjs';
import { connectObs } from './obs.mjs';
const env = loadEnv();
const { obs } = await connectObs(env, m => console.error(m));
const out = {};
out.version = (await obs.call('GetVersion')).obsVersion;
out.profile = (await obs.call('GetProfileList')).currentProfileName;
out.collection = (await obs.call('GetSceneCollectionList')).currentSceneCollectionName;
out.scene = (await obs.call('GetCurrentProgramScene')).currentProgramSceneName;
out.video = await obs.call('GetVideoSettings');
out.recordDir = (await obs.call('GetRecordDirectory')).recordDirectory;
for (const [c, k] of [['Output','Mode'],['SimpleOutput','RecFormat2'],['SimpleOutput','RecEncoder'],['SimpleOutput','RecQuality']])
  out[`${c}.${k}`] = (await obs.call('GetProfileParameter', { parameterCategory: c, parameterName: k })).parameterValue;
const items = (await obs.call('GetSceneItemList', { sceneName: env.OBS_SCENE })).sceneItems;
out.items = [];
for (const it of items) {
  const s = await obs.call('GetInputSettings', { inputName: it.sourceName });
  const t = await obs.call('GetSceneItemTransform', { sceneName: env.OBS_SCENE, sceneItemId: it.sceneItemId });
  out.items.push({ name: it.sourceName, kind: s.inputKind, settings: s.inputSettings,
    size: [t.sceneItemTransform.sourceWidth, t.sceneItemTransform.sourceHeight], bounds: [t.sceneItemTransform.boundsType, t.sceneItemTransform.boundsWidth, t.sceneItemTransform.boundsHeight] });
}
console.log(JSON.stringify(out, null, 2));
await obs.disconnect();
