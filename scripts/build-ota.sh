#!/usr/bin/env bash
# Cria o pacote de atualização ao vivo da app (zip da pasta site/) e o manifest.
# Os ficheiros ficam em site/ota/ e seguem para a Cloudflare no mesmo deploy do site.
set -euo pipefail

APP_VERSION="$(grep -oP "APP_VERSION='\K[0-9.]+" site/app.js)"
BUNDLE_VERSION="${APP_VERSION}-ota.${GITHUB_RUN_NUMBER:-0}"
FILE="bundle-${BUNDLE_VERSION}.zip"

rm -rf ota-build site/ota
mkdir -p ota-build site/ota
tar -C site --exclude='./ota' --exclude='./worker.js' --exclude='./wrangler.jsonc' --exclude='./_headers' --exclude='./.[!.]*' -cf - . | tar -C ota-build -xf -
test -f ota-build/index.html

(cd ota-build && zip -q -r -X "../site/ota/${FILE}" .)
CHECKSUM="$(sha256sum "site/ota/${FILE}" | cut -d' ' -f1)"

BUNDLE_VERSION="$BUNDLE_VERSION" FILE="$FILE" CHECKSUM="$CHECKSUM" node -e '
const fs = require("fs");
const control = JSON.parse(fs.readFileSync("ota-control.json", "utf8"));
const manifest = {
  version: process.env.BUNDLE_VERSION,
  file: process.env.FILE,
  checksum: process.env.CHECKSUM,
  enabled: control.enabled !== false,
  rollout: Math.max(0, Math.min(100, Number(control.rollout ?? 100))),
  minNativeVersionCode: Number(control.minNativeVersionCode ?? 0),
  builtAt: new Date().toISOString()
};
fs.writeFileSync("site/ota/manifest.json", JSON.stringify(manifest, null, 2));
console.log("OTA manifest:", manifest);
'
rm -rf ota-build
