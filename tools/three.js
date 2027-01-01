// Three.js comes with much that this game never uses, and every visitor would have to wait for it. This leaves that out
// and lets the graphics chip work on many programs at once. It changes the text of three.js 0.147 while the game is built.
import { readFileSync, readdirSync } from 'node:fs';

/** The materials of three.js that the game draws with. All others lose their shaders. */
const DRAWN = ['basic', 'lambert', 'depth'],
  KNOWN = /^(MeshBasic|LineBasic|MeshLambert|MeshDepth|Shader)Material$/,
  // Parts of those shaders for things that are never switched on.
  NEVER =
    /^(skin|morph|logdepthbuf|clipping_planes|cube_uv|envmap|bumpmap|displacementmap|normalmap|iridescence|clearcoat|transmission)/;

// Three.js 0.147 waits for each graphics program before it begins the next one. Later versions first ask a program for its
// uniforms when it is used, so the graphics chip can prepare many at once. This brings that here.
const LIST = 'materialProperties.uniformsList',
  CHANGES = [
    [/const progUniforms = program\.getUniforms\(\);\s+const uniformsList = .+;/, ''],
    [`${LIST} = uniformsList;`, `${LIST} = null;`],
    ...Array(2).fill([
      `upload( _gl, ${LIST}, m_uniforms`,
      `upload( _gl, ${LIST} ||= WebGLUniforms.seqWithValue( p_uniforms.seq, m_uniforms ), m_uniforms`,
    ]),
    // Headsets, and light that comes from photographs.
    [
      'new WebXRManager( _this, _gl )',
      '{ enabled: false, isPresenting: false, addEventListener() {}, removeEventListener() {}, setAnimationLoop() {}, dispose() {} }',
    ],
    ['new WebGLCubeUVMaps( _this )', '{ get: texture => texture, dispose() {} }'],
    // Animation files. Lines like these would keep all of it in.
    [/^(\w*KeyframeTrack|PropertyBinding)\.[\w.]+ = [^;]+;$/gm, ''],
  ];

/** All of the game's own code, to see what it asks three.js for. */
const ours = () =>
  readdirSync('client', { recursive: true })
    .filter(f => f.endsWith('.js'))
    .map(f => readFileSync(`client/${f}`, 'utf8'))
    .join('\n');

const includes = shader => [...shader.matchAll(/#include <(\w+)>/g)].map(([, name]) => name);

/** Empty every piece of a shader that nothing in the game includes. */
function dropShaders(three) {
  const code = ours(),
    strange = [...code.matchAll(/\bT\.(\w+Material)\b/g)].map(([, name]) => name).filter(name => !KNOWN.test(name));
  if (strange.length) throw new Error(`tools/three.js leaves out what ${strange[0]} needs.`);
  const variable = Object.fromEntries(
      [.../^const ShaderChunk = \{([^}]+)\}/m.exec(three)[1].matchAll(/(\w+): ([\w$]+)/g)].map(([, name, v]) => [
        name,
        v,
      ]),
    ),
    text = v => new RegExp(`^(?:var|const) ${v.replace('$', '\\$')} = (".*");$`, 'm').exec(three)[1],
    used = new Set(['shadowmap_pars_fragment']), // client/view/shaders.js changes it
    use = name => {
      if (used.has(name) || NEVER.test(name)) return;
      used.add(name);
      includes(text(variable[name])).forEach(use);
    },
    library = name =>
      new RegExp(`^\\t${name}: \\{[^]+?ShaderChunk\\.(\\w+),[^]+?ShaderChunk\\.(\\w+)`, 'm').exec(three);
  includes(text(variable.shadowmap_pars_fragment)).forEach(use);
  includes(code).forEach(use);
  for (const [, name] of three.matchAll(/ShaderChunk\[ '(\w+)' \]/g)) use(name); // put in front of every shader
  for (const name of DRAWN) library(name).slice(1).forEach(use);
  for (const [name, v] of Object.entries(variable)) if (!used.has(name)) three = three.replace(text(v), () => '""');
  return three;
}

export const slimThree = {
  name: 'slim-three',
  setup: ({ onLoad }) =>
    onLoad({ filter: /three\.module\.js$/ }, ({ path }) => {
      let contents = readFileSync(path, 'utf8');
      for (const [from, to] of CHANGES) {
        const next = contents.replace(from, to);
        if (next === contents) throw new Error(`Three.js has changed: ${from} is not in it.`);
        contents = next;
      }
      return { contents: dropShaders(contents) };
    }),
};
