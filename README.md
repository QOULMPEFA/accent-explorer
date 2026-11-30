# Hirochi Accent 动力总成拆解

将 `accent-explorer` 整个目录复制到网站静态资源目录。页面、查看器、贴图和模型均从同一目录加载，浏览时无需访问 CDN。建议服务器为 `.glb` 设置 MIME 类型 `model/gltf-binary`。如将模型放在其他域名，需要该服务器允许网站跨域读取。

## 协作与构建

网页入口是 `index.html`。编辑 `src/viewer.js` 可调整车型切换、标注和拆解控制。页面布局和样式分别在 `index.html` 和 `assets/viewer.css`，三款车的几何与动画保存在 `models/`。

在仓库根目录使用 Node.js 18 或更高版本构建查看器，提交时一并提交更新后的 `assets/viewer.js` 和许可文件。

```sh
npm ci
npm run build
```

`clover/index.html` 保存 Clover 服务器使用的单文件发布快照，内含模型、样式、脚本和渲染预览图。上述构建命令更新普通静态站点的查看器。更新 Clover 时需单独重新打包该快照。

## 嵌入网站

```html
<iframe
  src="/accent-explorer/index.html?model=mhev&amp;explode=1"
  title="Hirochi Accent 动力总成交互拆解"
  loading="lazy"
  style="display:block;width:100%;height:clamp(580px,85vh,900px);border:0"
></iframe>
```

`model` 可选 `ice`、`mhev`、`bev`，默认轻混。`explode` 为 0 到 1 的小数。0 是装配状态，0.5 是垂直三层状态，1 是完全展开。未指定进度时从整车开始。手机端可在页面内向下滚动查看部件列表。

本地预览可在本目录执行 `python -m http.server 8000 --bind 127.0.0.1`，再访问 `http://127.0.0.1:8000/`。使用 HTTP(S) 提供页面，以便浏览器读取 GLB。

## 交互

拖动模型旋转，滚轮或双指缩放。点击网格、浮动标注或部件列表，可高亮总成并阅读说明。“单独查看”会隐藏其余部件并将镜头移向选中总成。“返回整车”恢复全车。滑块支持连续拆解和复原，播放键从当前进度开始播放。点选“垂直三层”可直接停在 50%，再按播放键观看第二阶段。选中画布后也可通过方向键旋转。

## 上层车身和座舱

点“只看上层”可在同一条时间轴上查看车身和座舱。使用 `?model=mhev&view=upper&explode=0.5` 可直接进入轻混车上层即将展开的位置。0% 至 50% 时上层随整车垂直分层。50% 至 100% 时，各排座椅保持相对于骨架的装配位置。左右两侧各将前、后车门作为一组，同时向外移动。同侧两扇门保持原来的前后间距和朝向。车身中轴线上的部件沿竖直和前后方向退出。上层视图的“Blender 渲染图”打开三款车共用的车身分件图 `assets/studio-upper.jpg`。

查看器通过 `extras.parent_part = "body"` 查找上层总成，并读取每个节点的 `extras.part_id`、`label_zh` 和 `description_zh`。模型可用数值字段 `list_order` 排列列表，用 `pin_order` 指定默认标注的优先顺序。动画中的子件位移以父节点为参照。

拆离路径保留源网格。座椅与骨架在第二阶段的世界位置固定，左右门组等距外移 1.38 米。网格检查发现，原装配的门框、顶棚等接缝在最初脱离时仍有局部面片相交；从第 85 帧至终点的采样未发现新增上层交面。

## 棚拍光照与 Cycles 参考图

交互页面使用本地 HDR 棚灯环境、实时投影及物理材质。车漆包含透明清漆层，车窗可看到座椅。铸铝件有局部遮蔽，轮胎和散热器使用法线贴图。已有网站可直接采用 GLB 内的材质，并加载 `assets/studio.hdr` 作为环境光。使用其他灯光时，清漆反射、金属亮度和阴影会随之改变。

每个版本都附了一张 1500 × 960 的 Blender Cycles 离线渲染图，使用与交互初始视图相同的观察方向。点击页面中的“Blender 渲染图”可打开当前版本的带标注大图。图片位于 `assets/studio-ice.jpg`、`assets/studio-mhev.jpg`、`assets/studio-bev.jpg`，也能用于网页封面。各图标注聚焦主要动力部件，完整总成列表在交互视图中。

## 模型和可选总成

| 版本 | 文件 | 总成 |
| --- | --- | --- |
| 燃油 | `models/accent-ice.glb` | 发动机、6MT 变速箱、冷却组件、燃油箱、排气系统、底盘与车轮、车身与座舱 |
| 48V 轻混 | `models/accent-mhev.glb` | 发动机、6iMT 变速箱、48V 启动发电一体机、48V 电池包、冷却组件、燃油箱、排气系统、底盘与车轮、车身与座舱 |
| 纯电 | `models/accent-bev.glb` | 后桥驱动电机及半轴、电驱控制器、动力电池包外壳、电池模组阵列、冷却组件、底盘与车轮、车身与座舱 |

GLB 使用 glTF 2.0，Y 轴朝上，长度单位为米。每版独立包含网格、材质、贴图和名为 `Explode` 的 4 秒平移动画。一个场景根节点对应一个总成。根节点 `extras` 中的 `part_id` 可作为业务主键，`label_zh` 为中文标注，`description_zh` 为说明，`color` 为标注色。Web 查看器直接播放 GLB 中的 `Explode` 轨道。需要与滑块同步时，按时间采样动画即可获得各部件在中途和最终位置的姿态。第 0、2、4 秒分别是装配、三层分离和完全展开的位置。前两秒仅沿竖直方向移动，车身上升至顶层，动力与冷却等总成升到中层，底盘与车轮留在底层。后两秒的移动方向和先后顺序由各自的动画轨道控制，中轴线部件可沿上方、车头或车尾退出。四只车轮和各自轮圈以子节点成对向外移出。底盘固定，可独立选择。两个版本的同类总成使用相同的 `part_id`。

已有 Three.js 项目可以直接复用 GLB，例如在 `GLTFLoader` 加载完成后绑定现有滑块。

```js
scene.add(gltf.scene);
const mixer = new THREE.AnimationMixer(gltf.scene);
const clip = THREE.AnimationClip.findByName(gltf.animations, 'Explode');
const action = mixer.clipAction(clip);
action.setLoop(THREE.LoopOnce, 1);
action.clampWhenFinished = true;
action.play();
action.paused = true;
function setExplode(progress) {
  action.time = THREE.MathUtils.clamp(progress, 0, 1) * clip.duration;
  mixer.update(0);
}
function getPart(mesh) {
  for (let node = mesh; node; node = node.parent) {
    if (node.userData.part_id) return node.userData;
  }
}
```

## 模型范围与来源

五门车身和动力部件来自本项目中的 Hirochi Accent 1.4.0 展示场景。48V 轻混采用启动发电一体机及 0.50 kWh 电池包。变速箱展示外壳，轻混电池包展示整体外形。电池盖板、端子与紧固件，以及 ISG 端盖和散热筋是依照源网格外轮廓补建的示意外观。纯电版的十二个模组沿用示意布局。爆炸位移为展示而设。展示轮胎与部分表面纹理为可视化重建，原始发动机贴图缺失处以铸铝材质呈现。

资源作者为 mxmxrr。[Hirochi Accent 原资源页](https://www.beamng.com/resources/hirochi-accent.39452/)。资源包自带说明标明 “DO NOT REUPLOAD WITHOUT PERMISSION!”。将包含模型的文件发布到公开网站前，应取得原作者及相关权利人许可。Three.js 的 MIT 许可见 `assets/three-LICENSE.txt`。
