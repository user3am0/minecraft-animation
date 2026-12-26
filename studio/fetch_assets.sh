#!/bin/bash
# Official Mojang Bedrock samples (models, textures). Fetched at render time, never committed.
set -e
git clone -q --depth 1 --filter=blob:none --sparse https://github.com/Mojang/bedrock-samples.git /tmp/bs
git -C /tmp/bs sparse-checkout set resource_pack/models/entity resource_pack/textures/entity resource_pack/textures/blocks resource_pack/textures/items
mkdir -p mc
cp -r /tmp/bs/resource_pack/textures/blocks mc/blocks
cp -r /tmp/bs/resource_pack/textures/entity mc/entity
cp -r /tmp/bs/resource_pack/textures/items mc/items
cp -r /tmp/bs/resource_pack/models/entity mc/models
pip install -q pillow numpy >/dev/null 2>&1 || true
python3 -c "from PIL import Image;[Image.open(f'mc/blocks/{n}.tga').save(f'mc/blocks/{n}.png') for n in ['leaves_oak','tallgrass']]"
