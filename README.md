# Merry Christmas 3D 互动粒子照片圣诞树 ✨🎄

一款为手机/微信直接打开而深度优化的 **3D 粒子拍立得圣诞树** 网页应用：

- **4 套一键切换主题**：黑金奢华 / 浪漫粉雪 / 极光冰蓝 / 暖冬红金
- **丝滑触屏 + 可选 AI 隔空手势**：默认秒开无弹窗，点击「开启手势」可用摄像头 ✊ 握拳聚树、🖐️ 张手散开星河、👌 捏合看照片
- **3D 拍立得照片墙**：自动居中裁剪、不发白过曝、支持点击放大与上一张/下一张切换
- **微信 & 手机音乐解锁**：支持放入自定义 MP3，未放音乐时自动播放内置八音盒圣诞旋律
- **零国外 CDN 阻塞**：所有渲染资源本地打包，适合直接部署成公网链接发微信打开

## 1. 放入你们的照片
把照片放入项目根目录的 `raw-photos/` 文件夹（支持 jpg / png / webp），然后运行：
```bash
npm run prepare-photos
```
脚本会自动修正手机照片方向（防止竖拍变横）、压缩体积以加快微信打开速度，并生成 `public/photos/manifest.json`。

## 2. 更换背景音乐与文字
- **音乐**：把任意喜欢的 MP3 重命名为 `bgm.mp3` 放进 `public/music/bgm.mp3` 即可自动生效。
- **文字与照片文案**：编辑 `src/config.ts`。

## 3. 本地预览与打包
```bash
npm run dev      # 本地预览
npm run build    # 生成静态发布目录 dist/
```

## 4. 免费部署成微信可直接打开的链接（国内访问推荐）
1. **腾讯云 EdgeOne Pages（最推荐，国内 & 微信打开极快、免费）**：
   登录 https://pages.edgeone.ai → 直接拖拽上传 `dist/` 文件夹（或关联 GitHub 仓库），几秒内获得 HTTPS 分享链接。
2. **Cloudflare Pages**：
   登录 Cloudflare Pages → 直接上传 `dist/` 文件夹或运行 `npx wrangler pages deploy dist`。
3. **GitHub Pages**：
   推送代码到 GitHub 的 `main` 分支，在仓库 Settings → Pages 中选择 Source 为 `GitHub Actions` 即可自动上线。
