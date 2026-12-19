'use strict';
const normaliseGitUrl = value => value.replace(/^git\\+ssh:\\/\\/git@github\\.com\\//, 'git+https://github.com/');

const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),test=require('node:test');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8'),pkg=JSON.parse(read('package.json')),lock=JSON.parse(read('package-lock.json'));
const rev='4c2bb3d5d3c535bce2f1941eb9548388afac7150',dep=`git+https://github.com/conz20/Brightdesk-Voice.git#${rev}`;
test('Forms pins the shared Voice package revision',()=>{assert.equal(normaliseGitUrl(pkg.dependencies['@brightdesk/voice']), dep);assert.equal(normaliseGitUrl(lock.packages[''].dependencies['@brightdesk/voice']), dep);assert.equal(normaliseGitUrl(lock.packages['node_modules/@brightdesk/voice'].resolved), dep);});
test('main owns and disposes the local voice manager',()=>{const s=read('src/main.js');assert.match(s,/createVoiceManagerHost\(/);assert.match(s,/voiceManagerHost\?\.dispose\(\)/);});
test('preload exposes the dedicated manager launcher',()=>assert.match(read('src/preload.js'),/openVoiceConversion:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('brightdesk:voice-conversion:open-manager'\)/));
test('Forms sidebar opens the voice manager',()=>{assert.match(read('src/index.html'),/id="manage-voice-conversion"/);assert.match(read('src/app.js'),/window\.brightdesk\.openVoiceConversion\(\)/);});
test('installer packages the native RVC host and oneDNN',()=>{const c=read('electron-builder.app.config.js');assert.match(c,/prepareNativeHost\(/);assert.match(c,/release\/voice-native-host/);assert.match(c,/to:\s*'native-host'/);});
test('third-party notices include exact runtime source and consent gate',()=>{const c=read('scripts/verify-licenses.js');assert.match(c,/requiredVoiceDependency/);assert.match(c,/BUNDLED_VOICE_NOTICE_LINES/);assert.match(c,/source-voice permission/);});
