# Keystone (@openlyceum/keystone)

Shared building blocks for [OpenLyceum](https://github.com/OpenLyceum) SceneryStack simulations,
installed from npm like `scenerystack` itself. A sim that depends on it can be forked on its own:
`npm install` fetches Keystone, so there is nothing else to fork or copy.

## Install

```sh
npm install @openlyceum/keystone
```

`scenerystack` is a **peer dependency**: Keystone uses the sim's own copy. Two copies would break
namespace registration, `instanceof` checks and SceneryStack's global init state. `npm ls scenerystack`
must show exactly one version.

## Entry points

| Import | Contents |
| --- | --- |
| `@openlyceum/keystone/time` | `TimeModel`: composable play/pause, elapsed time, slow/normal/fast speeds |
| `@openlyceum/keystone/dispose` | `disposeChildren`: dispose an exclusively owned child tree before a rebuild |
| `@openlyceum/keystone/video-analysis/<path>.js` | The Direct Measurement Video engine: `model/VideoAnalysisModel.js`, `view/VideoAnalysisScreenView.js`, `view/createCalculationRow.js`, `view/createCurrentDetailsProperty.js`, `view/VideoAnalysisKeyboardHelpContent.js`, `VideoAnalysisColors.js`, … |

```ts
import { TimeModel } from "@openlyceum/keystone/time";
import { VideoAnalysisModel } from "@openlyceum/keystone/video-analysis/model/VideoAnalysisModel.js";
```

The modules are plain ES modules with `.d.ts` types, so import them **after** the sim's bootstrap
chain (`brand.js` must stay the first import in `main.ts`), the same as any `scenerystack/*` module.

### Video-analysis engine

The engine has its own namespace (`video-analysis`), colours, constants and strings (en, es, fr), and
never imports host code. Host sims supply screen text, clip constants and calculation rows through the
`VideoAnalysisModel` / `VideoAnalysisScreenView` options. Clips load from `<BASE_URL>videos/<stem>.{webm,mp4}`,
where `BASE_URL` is the host's Vite `base`, so the sim keeps its clips in `public/videos/`.

### Testing a sim that uses Keystone (Vitest)

Vitest hands `node_modules` straight to Node, which would load a second scenerystack instance under the
Keystone. Inline Keystone so it goes through Vite like the sim's own code:

```ts
// vitest.config.ts → test
server: { deps: { inline: [/@openlyceum\/keystone/] } },
```

## Developing Keystone

```sh
npm install
npm run lint && npm run check && npm test && npm run build
```

To try a change in a sim before publishing: `npm pack` here, then
`npm install ../Keystone/openlyceum-keystone-<version>.tgz` in the sim. Never commit a `file:` or `link:`
dependency.

## Versioning and releases

See the [changelog](CHANGELOG.md) for release notes. Keystone follows semantic versioning. While the version is `0.x`, a minor bump may break the API. After configuring npm trusted publishing for `publish.yml`, release from a clean, tested main branch with
`npm version <patch|minor|major> && git push --follow-tags`; the `publish.yml` workflow publishes the
tag to npm with provenance.

## License

AGPL-3.0-or-later. See [LICENSE](LICENSE).
