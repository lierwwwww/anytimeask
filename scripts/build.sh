#!/bin/zsh
set -euo pipefail
project_dir="${0:A:h:h}"
app_path="$project_dir/build/随时问.app"
# Never silently replace a stable signing identity with an ad-hoc signature.
if [[ -z "${SIGN_IDENTITY:-}" && "${ALLOW_UNSIGNED:-0}" != "1" ]]; then
  print -u2 '请设置 SIGN_IDENTITY 使用自己的签名身份；仅本机调试可明确设置 ALLOW_UNSIGNED=1。'
  exit 1
fi
if [[ -e "$app_path" ]]; then
  print -u2 'build/随时问.app 已存在。请先将旧构建移走，再重新构建。'
  exit 1
fi
mkdir -p "$project_dir/build"
combined_source="$project_dir/build/.app-source.js"
trap '/bin/rm -f "$combined_source"' EXIT
/bin/cat "$project_dir/src/motion.js" "$project_dir/src/app.js" > "$combined_source"
/usr/bin/osacompile -s -l JavaScript -o "$app_path" "$combined_source"
/bin/cp "$project_dir/src/Info.plist" "$app_path/Contents/Info.plist"
for asset in AppIcon.icns PinOff.png PinOn.png MenuBarIcon.png; do
  /bin/cp "$project_dir/assets/$asset" "$app_path/Contents/Resources/$asset"
done
/usr/bin/plutil -lint "$app_path/Contents/Info.plist"
if [[ -n "${SIGN_IDENTITY:-}" ]]; then
  /usr/bin/codesign --force --sign "$SIGN_IDENTITY" --timestamp=none "$app_path"
  /usr/bin/codesign --verify --strict "$app_path"
  print '已完成本地签名。此脚本不执行 Apple 公证。'
else
  /usr/bin/codesign --remove-signature "$app_path" 2>/dev/null || true
  print '未签名的本机调试构建：不应作为正式公开安装包。'
fi
print -r -- "$app_path"
