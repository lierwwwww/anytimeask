#!/bin/zsh
set -euo pipefail
project_dir="${0:A:h:h}"
app_path="${1:-$project_dir/build/随时问.app}"
if [[ ! -d "$app_path" || ! -f "$app_path/Contents/Info.plist" ]]; then
  print -u2 '找不到应用，请先构建，或传入已完成签名的 .app 路径。'
  exit 1
fi
/usr/bin/codesign --verify --strict "$app_path"
archive_path="$project_dir/dist/AnytimeAsk-v0.1.0-beta.1-macos.zip"
mkdir -p "$project_dir/dist"
if [[ -e "$archive_path" ]]; then
  print -u2 '压缩包已存在，请先移走旧包。'
  exit 1
fi
/usr/bin/ditto -c -k --sequesterRsrc --keepParent "$app_path" "$archive_path"
(cd "$project_dir/dist" && /usr/bin/shasum -a 256 "${archive_path:t}") > "$archive_path.sha256"
print -r -- "$archive_path"
