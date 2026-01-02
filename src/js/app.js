// 数字孪生地球3D可视化应用
class Earth3D {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.earth = null;
        this.clouds = null;
        this.controls = null;
        this.markers = [];
        this.buildings = [];
        this.animationId = null;
        this.keys = {};
        this.moveSpeed = 0.5;
        this.selectedBuilding = null;
        this.selectedFloor = null;
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        
        // 新增功能相关
        this.is3DMode = true;
        this.mapType = 'satellite'; // normal, satellite, terrain - 默认使用卫星图
        this.currentZoom = 2.0;
        
        // 瓦片加载系统
        this.tileLoader = null;
        this.useTileSystem = false; // 默认使用真实卫星地球纹理
        this.tileUpdateCounter = 0;
        
        this.init();
        this.setupControls();
        this.setupKeyboardControls();
        this.setupMouseControls();
        this.setupToolbar();
        this.animate();
    }

    init() {
        console.log('[Earth3D] ========== 开始初始化 ==========');
        console.log('[Earth3D] 创建场景...');
        // 创建场景（深色星空背景，类似图片）
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000000);  // 纯黑背景
        this.scene.fog = null;  // 无雾效
        console.log('[Earth3D] ✓ 场景创建完成');

        // 创建相机
        console.log('[Earth3D] 创建相机...');
        const container = document.getElementById('canvas-container');
        const width = container.clientWidth;
        const height = container.clientHeight;
        console.log(`[Earth3D] 容器尺寸: ${width}x${height}`);
        
        this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        this.camera.position.set(0, 0, 15);
        console.log(`[Earth3D] ✓ 相机创建完成，位置: (${this.camera.position.x}, ${this.camera.position.y}, ${this.camera.position.z})`);

        // 创建渲染器
        console.log('[Earth3D] 创建渲染器...');
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        container.appendChild(this.renderer.domElement);
        console.log(`[Earth3D] ✓ 渲染器创建完成，像素比: ${window.devicePixelRatio}`);

        // 添加轨道控制器（延迟初始化，确保OrbitControls已加载）
        console.log('[Earth3D] 初始化轨道控制器...');
        this.initOrbitControls();

        // 添加光源
        console.log('[Earth3D] 添加光源...');
        this.addLights();
        console.log('[Earth3D] ✓ 光源添加完成');

        // 初始化瓦片加载系统
        console.log('[Earth3D] 初始化瓦片加载系统...');
        this.tileLoader = new TileLoader(this.scene, 5);
        
        // 总是创建基础地球作为背景
        console.log('[Earth3D] 创建基础地球...');
        this.createEarth();
        
        // 如果使用瓦片系统，在瓦片加载后隐藏基础地球
        if (this.useTileSystem) {
            console.log('[Earth3D] 使用瓦片系统模式（10米精度3D地图）');
            // 初始时隐藏基础地球，等待瓦片加载
            if (this.earth) {
                this.earth.visible = false;
                console.log('[Earth3D] 基础地球已隐藏，等待瓦片加载');
            }
            // 瓦片模式下，初始加载中国中心区域
            setTimeout(() => {
                console.log('[Earth3D] 开始初始瓦片加载...');
                const distance = this.camera.position.length();
                const zoom = Math.max(1, Math.min(18, 18 - Math.log2(Math.max(distance / 5, 0.1))));
                console.log(`[Earth3D] 初始相机距离: ${distance.toFixed(2)}, 计算缩放级别: ${zoom.toFixed(2)}`);
                this.tileLoader.updateVisibleTiles(this.camera, zoom, this.mapType).then(() => {
                    console.log('[Earth3D] 初始瓦片加载完成');
                }).catch(err => {
                    console.error('[Earth3D] 瓦片加载失败，显示基础地球:', err);
                    // 如果瓦片加载失败，显示基础地球
                    if (this.earth) {
                        this.earth.visible = true;
                    }
                });
            }, 500);
        } else {
            console.log('[Earth3D] 使用普通地球模式');
        }

        // 创建云层
        console.log('[Earth3D] 创建云层...');
        this.createClouds();
        console.log('[Earth3D] ✓ 云层创建完成');

        // 添加标记点
        console.log('[Earth3D] 添加标记点...');
        this.addMarkers();
        console.log(`[Earth3D] ✓ 标记点添加完成，共 ${this.markers.length} 个`);

        // 添加建筑物
        console.log('[Earth3D] 添加建筑物...');
        this.addBuildings();
        console.log(`[Earth3D] ✓ 建筑物添加完成，共 ${this.buildings.length} 个`);

        // 添加星空背景
        console.log('[Earth3D] 创建星空背景...');
        this.createStarField();
        console.log('[Earth3D] ✓ 星空背景创建完成');

        // 窗口大小调整
        window.addEventListener('resize', () => this.onWindowResize());
        console.log('[Earth3D] ✓ 窗口大小调整监听器已添加');
        console.log('[Earth3D] ========== 初始化完成 ==========');
    }

    addLights() {
        // 环境光（降低亮度，更真实）
        const ambientLight = new THREE.AmbientLight(0x404040, 0.3);
        this.scene.add(ambientLight);

        // 主光源（太阳光，模拟真实光照）
        const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
        directionalLight.position.set(10, 5, 5);
        directionalLight.castShadow = false;
        this.scene.add(directionalLight);

        // 补充光源（模拟地球反射）
        const fillLight = new THREE.DirectionalLight(0xffffff, 0.3);
        fillLight.position.set(-5, 0, -5);
        this.scene.add(fillLight);
    }

    createEarth() {
        const geometry = new THREE.SphereGeometry(5, 64, 64);
        
        // 使用真实的卫星地球纹理（使用可访问的CDN）
        const textureLoader = new THREE.TextureLoader();
        
        // 真实卫星地球纹理URL（多个备用源）
        const earthTextureUrls = [
            // 使用GitHub上的真实地球纹理（通过CDN代理）
            'https://raw.githubusercontent.com/turban/webgl-earth/master/images/2_no_clouds_4k.jpg',
            // NASA Blue Marble（如果可访问）
            'https://eoimages.gsfc.nasa.gov/images/imagerecords/73000/73909/world.topo.bathy.200412.3x5400x2700.jpg',
            // Wikimedia Commons
            'https://upload.wikimedia.org/wikipedia/commons/8/83/Equirectangular_projection_SW.jpg',
            // Solar System Scope
            'https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg'
        ];
        
        console.log('[Earth3D] 开始加载真实卫星地球纹理...');
        
        // 尝试加载真实卫星地球纹理
        const earthTexture = textureLoader.load(
            earthTextureUrls[0],
            (texture) => {
                console.log('[Earth3D] ✓ 真实卫星地球纹理加载成功');
                texture.wrapS = THREE.RepeatWrapping;
                texture.wrapT = THREE.ClampToEdgeWrapping;
                if (this.earth && this.earth.material) {
                    this.earth.material.map = texture;
                    this.earth.material.needsUpdate = true;
                }
            },
            (progress) => {
                if (progress.total > 0) {
                    const percent = (progress.loaded / progress.total) * 100;
                    console.log(`[Earth3D] 纹理加载进度: ${percent.toFixed(1)}%`);
                }
            },
            (error) => {
                console.warn('[Earth3D] 主纹理加载失败，尝试备用URL...', error);
                // 尝试备用URL
                this.loadBackupEarthTexture(earthTextureUrls.slice(1));
            }
        );
        
        // 先创建程序化纹理作为默认纹理（确保地球始终可见）
        const defaultTexture = this.createEarthTexture();
        
        // 创建地球材质（使用默认纹理，后续会替换为真实纹理）
        const material = new THREE.MeshPhongMaterial({
            map: defaultTexture,  // 使用程序化纹理作为默认
            bumpMap: this.createBumpMap(),
            bumpScale: 0.05,
            specularMap: this.createSpecularMap(),
            specular: new THREE.Color(0x111111),
            shininess: 2,
            emissive: new THREE.Color(0x000000),
            emissiveIntensity: 0,
            // 确保材质可见
            color: 0xffffff,
            transparent: false,
            opacity: 1.0
        });

        this.earth = new THREE.Mesh(geometry, material);
        this.scene.add(this.earth);
        
        console.log('[Earth3D] ✓ 基础地球已创建（使用程序化纹理）');
        
        // 注意：earthTexture会在加载完成后自动更新材质
    }
    
    loadBackupEarthTexture(urls) {
        if (urls.length === 0) {
            console.warn('[Earth3D] 所有真实纹理URL都加载失败，继续使用程序化纹理');
            // 不替换纹理，继续使用程序化纹理（已经创建好了）
            return;
        }
        
        const textureLoader = new THREE.TextureLoader();
        textureLoader.load(
            urls[0],
            (texture) => {
                console.log('[Earth3D] ✓ 备用卫星地球纹理加载成功');
                texture.wrapS = THREE.RepeatWrapping;
                texture.wrapT = THREE.ClampToEdgeWrapping;
                if (this.earth && this.earth.material) {
                    this.earth.material.map = texture;
                    this.earth.material.needsUpdate = true;
                    console.log('[Earth3D] ✓ 地球纹理已更新为备用卫星图');
                }
            },
            undefined,
            (error) => {
                console.warn('[Earth3D] 备用纹理加载失败，尝试下一个...', error);
                this.loadBackupEarthTexture(urls.slice(1));
            }
        );
    }

    createEarthTexture() {
        // 创建真实卫星影像风格的地球纹理（NASA Blue Marble风格）
        const canvas = document.createElement('canvas');
        canvas.width = 2048;
        canvas.height = 1024;
        const ctx = canvas.getContext('2d');

        // 绘制海洋基础（真实卫星图的海洋颜色：深蓝到浅蓝）
        const oceanGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
        oceanGradient.addColorStop(0, '#0d1b2a');      // 极地深蓝
        oceanGradient.addColorStop(0.2, '#1b3a5b');    // 深蓝
        oceanGradient.addColorStop(0.4, '#2d5a87');    // 中蓝
        oceanGradient.addColorStop(0.5, '#3d7ab8');    // 浅蓝（赤道附近）
        oceanGradient.addColorStop(0.6, '#2d5a87');    // 中蓝
        oceanGradient.addColorStop(0.8, '#1b3a5b');    // 深蓝
        oceanGradient.addColorStop(1, '#0d1b2a');     // 极地深蓝
        ctx.fillStyle = oceanGradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // 添加海洋深度变化和细节
        this.drawOceanDepth(ctx, canvas.width, canvas.height);

        // 绘制大陆（使用真实卫星图颜色和更准确的分布）
        this.drawContinents(ctx, canvas.width, canvas.height);

        // 添加大气效果和云层阴影
        this.addAtmosphereEffect(ctx, canvas.width, canvas.height);

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        return texture;
    }

    drawOceanDepth(ctx, width, height) {
        // 绘制海洋深度变化，模拟真实海底地形和洋流
        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const index = (y * width + x) * 4;
                
                // 计算纬度（影响海洋颜色）
                const lat = (y / height - 0.5) * 2; // -1 到 1
                const latFactor = Math.abs(lat);
                
                // 使用多层噪声模拟海洋深度和洋流
                const noise1 = Math.sin(x * 0.005) * Math.cos(y * 0.005) * 0.15;
                const noise2 = Math.sin(x * 0.02) * Math.cos(y * 0.02) * 0.08;
                const noise3 = Math.sin(x * 0.05) * Math.cos(y * 0.05) * 0.05;
                const depth = 0.75 + noise1 + noise2 + noise3;
                
                // 根据纬度调整颜色（赤道更亮，极地更暗）
                const brightness = 1 - latFactor * 0.3;
                
                // 真实卫星图的海洋颜色（RGB值）
                const baseR = 13;   // #0d
                const baseG = 27;  // #1b
                const baseB = 42;  // #2a
                
                data[index] = Math.floor(baseR * depth * brightness);      // R
                data[index + 1] = Math.floor(baseG * depth * brightness);  // G
                data[index + 2] = Math.floor(baseB * depth * brightness);  // B
                data[index + 3] = 255;  // A
            }
        }
        
        ctx.putImageData(imageData, 0, 0);
    }

    drawContinents(ctx, width, height) {
        // 绘制真实卫星图风格的大陆（更准确的分布和颜色）
        const continents = [
            // 亚洲（真实卫星图颜色：绿褐色到黄绿色）
            { 
                x: 0.36, y: 0.28, w: 0.30, h: 0.42,
                baseColor: '#5a6d33',  // 基础绿色
                variation: 0.15,
                detail: true,
                name: 'asia'
            },
            // 中国区域（更明显的绿色，表示植被丰富）
            { 
                x: 0.39, y: 0.33, w: 0.14, h: 0.16,
                baseColor: '#6a7d43',  // 亮绿色
                variation: 0.2,
                detail: true,
                name: 'china'
            },
            // 欧洲（混合绿色和褐色）
            { 
                x: 0.27, y: 0.20, w: 0.13, h: 0.20,
                baseColor: '#5a6d33',
                variation: 0.12,
                detail: true,
                name: 'europe'
            },
            // 非洲（黄褐色，表示沙漠和草原）
            { 
                x: 0.31, y: 0.40, w: 0.14, h: 0.30,
                baseColor: '#8b6f47',  // 黄褐色
                variation: 0.18,
                detail: true,
                name: 'africa'
            },
            // 北美洲（绿色到褐色混合）
            { 
                x: 0.10, y: 0.24, w: 0.20, h: 0.26,
                baseColor: '#6a7d43',
                variation: 0.15,
                detail: true,
                name: 'north_america'
            },
            // 南美洲（深绿色，表示热带雨林）
            { 
                x: 0.17, y: 0.50, w: 0.12, h: 0.26,
                baseColor: '#4a6d23',  // 深绿色
                variation: 0.2,
                detail: true,
                name: 'south_america'
            },
            // 澳洲（黄绿色，表示干旱地区）
            { 
                x: 0.64, y: 0.60, w: 0.14, h: 0.14,
                baseColor: '#7a8d53',  // 黄绿色
                variation: 0.15,
                detail: true,
                name: 'australia'
            },
            // 格陵兰（白色，表示冰雪）
            { 
                x: 0.20, y: 0.08, w: 0.08, h: 0.12,
                baseColor: '#d0d0d0',  // 灰白色
                variation: 0.1,
                detail: false,
                name: 'greenland'
            },
            // 南极洲（白色，表示冰雪）
            { 
                x: 0.50, y: 0.92, w: 0.40, h: 0.08,
                baseColor: '#e0e0e0',  // 白色
                variation: 0.05,
                detail: false,
                name: 'antarctica'
            }
        ];

        continents.forEach(continent => {
            // 绘制主轮廓
            this.drawContinentShape(ctx, width, height, continent);

            // 添加细节纹理（模拟卫星图的细节）
            if (continent.detail) {
                this.addContinentDetail(ctx, 
                    continent.x * width, 
                    continent.y * height,
                    continent.w * width,
                    continent.h * height,
                    continent.baseColor,
                    continent.variation
                );
            }
        });
    }

    drawContinentShape(ctx, width, height, continent) {
        // 绘制更真实的大陆形状（使用椭圆和路径组合）
        ctx.fillStyle = continent.baseColor;
        ctx.beginPath();
        
        // 使用椭圆作为基础形状
        ctx.ellipse(
            continent.x * width,
            continent.y * height,
            continent.w * width * 0.5,
            continent.h * height * 0.5,
            0, 0, Math.PI * 2
        );
        
        // 添加一些不规则性，使形状更真实
        if (continent.name === 'asia') {
            // 亚洲：添加更多细节
            ctx.ellipse(
                (continent.x + 0.05) * width,
                (continent.y + 0.1) * height,
                continent.w * width * 0.3,
                continent.h * height * 0.2,
                0, 0, Math.PI * 2
            );
        } else if (continent.name === 'africa') {
            // 非洲：更窄的形状
            ctx.ellipse(
                continent.x * width,
                continent.y * height,
                continent.w * width * 0.4,
                continent.h * height * 0.5,
                0, 0, Math.PI * 2
            );
        }
        
        ctx.fill();
    }

    addContinentDetail(ctx, x, y, w, h, baseColor, variation = 0.15) {
        // 添加大陆细节纹理，模拟真实卫星图的纹理变化
        const imageData = ctx.getImageData(x - w/2, y - h/2, w, h);
        const data = imageData.data;
        
        // 解析基础颜色
        const baseR = parseInt(baseColor.substr(1, 2), 16);
        const baseG = parseInt(baseColor.substr(3, 2), 16);
        const baseB = parseInt(baseColor.substr(5, 2), 16);
        
        for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] > 0) {  // 如果是不透明像素（陆地）
                // 使用多层噪声模拟地形、植被和气候的变化
                const px = (i / 4) % w;
                const py = Math.floor((i / 4) / w);
                
                // 多层噪声
                const noise1 = Math.sin(px * 0.1) * Math.cos(py * 0.1) * variation;
                const noise2 = Math.sin(px * 0.05) * Math.cos(py * 0.05) * variation * 0.5;
                const noise3 = Math.sin(px * 0.02) * Math.cos(py * 0.02) * variation * 0.3;
                const totalNoise = noise1 + noise2 + noise3;
                
                // 应用颜色变化（保持色调，只改变亮度）
                const brightness = 1 + totalNoise;
                data[i] = Math.max(0, Math.min(255, baseR * brightness));      // R
                data[i + 1] = Math.max(0, Math.min(255, baseG * brightness));   // G
                data[i + 2] = Math.max(0, Math.min(255, baseB * brightness));   // B
            }
        }
        
        ctx.putImageData(imageData, x - w/2, y - h/2);
    }

    addAtmosphereEffect(ctx, width, height) {
        // 添加大气效果（边缘渐变）
        const gradient = ctx.createRadialGradient(
            width / 2, height / 2, 0,
            width / 2, height / 2, Math.max(width, height) / 2
        );
        gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
        gradient.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
    }

    createBumpMap() {
        // 创建地形凹凸贴图（模拟真实地形）
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        
        // 基础灰度
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // 添加地形细节（使用噪声）
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        
        for (let y = 0; y < canvas.height; y++) {
            for (let x = 0; x < canvas.width; x++) {
                const index = (y * canvas.width + x) * 4;
                // 生成地形高度（0-255）
                const noise = Math.sin(x * 0.02) * Math.cos(y * 0.02) * 30 + 
                             Math.sin(x * 0.05) * Math.cos(y * 0.05) * 15;
                const height = 128 + noise;
                
                data[index] = height;      // R
                data[index + 1] = height;  // G
                data[index + 2] = height;  // B
                data[index + 3] = 255;     // A
            }
        }
        
        ctx.putImageData(imageData, 0, 0);

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        return texture;
    }

    createSpecularMap() {
        // 创建高光贴图（海洋区域有高光，陆地无高光）
        const canvas = document.createElement('canvas');
        canvas.width = 2048;
        canvas.height = 1024;
        const ctx = canvas.getContext('2d');
        
        // 默认陆地（低高光）
        ctx.fillStyle = '#202020';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // 海洋区域（较高高光，模拟水面反射）
        const oceanGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
        oceanGradient.addColorStop(0, '#404040');
        oceanGradient.addColorStop(0.3, '#505050');
        oceanGradient.addColorStop(0.5, '#606060');
        oceanGradient.addColorStop(0.7, '#505050');
        oceanGradient.addColorStop(1, '#404040');
        ctx.fillStyle = oceanGradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        // 绘制陆地区域（低高光）
        const continents = [
            { x: 0.35, y: 0.25, w: 0.28, h: 0.45 },
            { x: 0.38, y: 0.32, w: 0.12, h: 0.15 },
            { x: 0.28, y: 0.18, w: 0.12, h: 0.22 },
            { x: 0.32, y: 0.42, w: 0.12, h: 0.32 },
            { x: 0.12, y: 0.22, w: 0.18, h: 0.28 },
            { x: 0.18, y: 0.52, w: 0.10, h: 0.28 },
            { x: 0.62, y: 0.62, w: 0.12, h: 0.12 }
        ];
        
        ctx.fillStyle = '#101010';  // 陆地低高光
        continents.forEach(continent => {
            ctx.beginPath();
            ctx.ellipse(
                continent.x * canvas.width,
                continent.y * canvas.height,
                continent.w * canvas.width * 0.5,
                continent.h * canvas.height * 0.5,
                0, 0, Math.PI * 2
            );
            ctx.fill();
        });

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        return texture;
    }

    createClouds() {
        const geometry = new THREE.SphereGeometry(5.1, 32, 32);
        
        const material = new THREE.MeshPhongMaterial({
            map: this.createCloudTexture(),
            transparent: true,
            opacity: 0.4,
            side: THREE.DoubleSide
        });

        this.clouds = new THREE.Mesh(geometry, material);
        this.scene.add(this.clouds);
    }

    createCloudTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        
        // 创建云层纹理
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 50; i++) {
            const x = Math.random() * canvas.width;
            const y = Math.random() * canvas.height;
            const radius = 20 + Math.random() * 40;
            
            const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
            gradient.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
            gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        return texture;
    }

    createStarField() {
        const starsGeometry = new THREE.BufferGeometry();
        const starsMaterial = new THREE.PointsMaterial({
            color: 0xffffff,
            size: 0.1
        });

        const starsVertices = [];
        for (let i = 0; i < 10000; i++) {
            const x = (Math.random() - 0.5) * 2000;
            const y = (Math.random() - 0.5) * 2000;
            const z = (Math.random() - 0.5) * 2000;
            starsVertices.push(x, y, z);
        }

        starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starsVertices, 3));
        const stars = new THREE.Points(starsGeometry, starsMaterial);
        this.scene.add(stars);
    }

    addMarkers() {
        // 添加一些重要城市的标记点
        const cities = [
            { name: '北京', lat: 39.9042, lon: 116.4074, color: 0xff0000 },
            { name: '上海', lat: 31.2304, lon: 121.4737, color: 0x00ff00 },
            { name: '纽约', lat: 40.7128, lon: -74.0060, color: 0x0000ff },
            { name: '伦敦', lat: 51.5074, lon: -0.1278, color: 0xffff00 },
            { name: '东京', lat: 35.6762, lon: 139.6503, color: 0xff00ff },
            { name: '悉尼', lat: -33.8688, lon: 151.2093, color: 0x00ffff }
        ];

        cities.forEach(city => {
            const marker = this.createMarker(city.lat, city.lon, city.color);
            marker.userData = { name: city.name, lat: city.lat, lon: city.lon, type: 'city' };
            this.markers.push(marker);
            this.scene.add(marker);
        });

        this.updateMarkerList();
    }

    addBuildings() {
        // 添加建筑物数据
        const buildingData = [
            {
                name: '上海中心大厦',
                lat: 31.2337,
                lon: 121.5050,
                height: 2.5,
                floors: 128,
                address: '上海市浦东新区陆家嘴环路1000号',
                floorsInfo: [
                    { floor: 'B3-B1', desc: '停车场' },
                    { floor: '1-5', desc: '商业区' },
                    { floor: '6-20', desc: '办公区A' },
                    { floor: '21-50', desc: '办公区B' },
                    { floor: '51-80', desc: '办公区C' },
                    { floor: '81-100', desc: '酒店' },
                    { floor: '101-128', desc: '观景台' }
                ]
            },
            {
                name: '北京国贸大厦',
                lat: 39.9174,
                lon: 116.4580,
                height: 2.0,
                floors: 80,
                address: '北京市朝阳区建国门外大街1号',
                floorsInfo: [
                    { floor: 'B2-B1', desc: '停车场' },
                    { floor: '1-10', desc: '商业区' },
                    { floor: '11-40', desc: '办公区A' },
                    { floor: '41-70', desc: '办公区B' },
                    { floor: '71-80', desc: '会议中心' }
                ]
            },
            {
                name: '深圳平安金融中心',
                lat: 22.5347,
                lon: 114.0556,
                height: 2.3,
                floors: 118,
                address: '深圳市福田区益田路5033号',
                floorsInfo: [
                    { floor: 'B4-B1', desc: '停车场' },
                    { floor: '1-8', desc: '商业区' },
                    { floor: '9-50', desc: '办公区A' },
                    { floor: '51-90', desc: '办公区B' },
                    { floor: '91-118', desc: '观景台' }
                ]
            }
        ];

        buildingData.forEach(building => {
            const buildingObj = this.createBuilding(building);
            buildingObj.userData = building;
            this.buildings.push(buildingObj);
            this.scene.add(buildingObj);
        });
    }

    createBuilding(data) {
        const group = new THREE.Group();
        
        // 将经纬度转换为3D坐标
        const phi = (90 - data.lat) * (Math.PI / 180);
        const theta = (data.lon + 180) * (Math.PI / 180);

        const x = -(5.2 * Math.sin(phi) * Math.cos(theta));
        const z = (5.2 * Math.sin(phi) * Math.sin(theta));
        const y = (5.2 * Math.cos(phi));

        // 创建建筑物主体
        const geometry = new THREE.BoxGeometry(0.3, data.height, 0.3);
        const material = new THREE.MeshPhongMaterial({
            color: 0x888888,
            emissive: 0x222222,
            specular: 0x111111
        });
        const building = new THREE.Mesh(geometry, material);
        building.position.set(0, data.height / 2, 0);
        group.add(building);

        // 添加窗户效果
        for (let i = 0; i < data.floors; i++) {
            const floorHeight = data.height / data.floors;
            const windowGeometry = new THREE.PlaneGeometry(0.25, floorHeight * 0.6);
            const windowMaterial = new THREE.MeshBasicMaterial({
                color: Math.random() > 0.5 ? 0xffffaa : 0x444444,
                transparent: true,
                opacity: 0.8
            });
            const window = new THREE.Mesh(windowGeometry, windowMaterial);
            window.position.set(0.16, i * floorHeight - data.height / 2 + floorHeight / 2, 0);
            group.add(window);
        }

        // 添加顶部标识
        const topGeometry = new THREE.ConeGeometry(0.2, 0.3, 8);
        const topMaterial = new THREE.MeshPhongMaterial({ color: 0xff0000 });
        const top = new THREE.Mesh(topGeometry, topMaterial);
        top.position.set(0, data.height, 0);
        group.add(top);

        group.position.set(x, y, z);
        
        // 使建筑物朝向相机方向
        const direction = new THREE.Vector3(-x, -y, -z).normalize();
        group.lookAt(group.position.clone().add(direction));

        return group;
    }

    createMarker(lat, lon, color) {
        // 将经纬度转换为3D坐标
        const phi = (90 - lat) * (Math.PI / 180);
        const theta = (lon + 180) * (Math.PI / 180);

        const x = -(5.2 * Math.sin(phi) * Math.cos(theta));
        const z = (5.2 * Math.sin(phi) * Math.sin(theta));
        const y = (5.2 * Math.cos(phi));

        // 创建标记点
        const geometry = new THREE.SphereGeometry(0.1, 16, 16);
        const material = new THREE.MeshBasicMaterial({ color: color });
        const marker = new THREE.Mesh(geometry, material);
        marker.position.set(x, y, z);

        // 添加光晕效果
        const glowGeometry = new THREE.SphereGeometry(0.15, 16, 16);
        const glowMaterial = new THREE.MeshBasicMaterial({
            color: color,
            transparent: true,
            opacity: 0.3
        });
        const glow = new THREE.Mesh(glowGeometry, glowMaterial);
        marker.add(glow);

        return marker;
    }

    updateMarkerList() {
        const markerList = document.getElementById('marker-list');
        if (!markerList) return; // 如果元素不存在，直接返回
        
        markerList.innerHTML = '';
        
        this.markers.forEach((marker, index) => {
            const item = document.createElement('div');
            item.className = 'marker-item';
            item.textContent = marker.userData.name;
            item.onclick = () => this.focusOnMarker(marker);
            markerList.appendChild(item);
        });
    }

    focusOnMarker(marker) {
        const lat = marker.userData.lat;
        const lon = marker.userData.lon;
        
        const phi = (90 - lat) * (Math.PI / 180);
        const theta = (lon + 180) * (Math.PI / 180);

        const x = -(8 * Math.sin(phi) * Math.cos(theta));
        const z = (8 * Math.sin(phi) * Math.sin(theta));
        const y = (8 * Math.cos(phi));

        // 平滑移动到标记点
        this.animateCameraTo(new THREE.Vector3(x, y, z));
    }

    animateCameraTo(targetPosition) {
        const startPosition = this.camera.position.clone();
        const duration = 2000; // 2秒
        const startTime = Date.now();

        const animate = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            
            // 使用缓动函数
            const easeProgress = 1 - Math.pow(1 - progress, 3);
            
            this.camera.position.lerpVectors(startPosition, targetPosition, easeProgress);
            if (this.controls) {
                this.controls.update();
            }

            if (progress < 1) {
                requestAnimationFrame(animate);
            }
        };
        animate();
    }

    initOrbitControls() {
        // 尝试多次初始化，确保OrbitControls已加载
        const maxAttempts = 15;
        let attempts = 0;
        
        const tryInit = () => {
            attempts++;
            console.log(`[Earth3D] 尝试初始化OrbitControls (${attempts}/${maxAttempts})...`);
            console.log('[Earth3D] 检查THREE:', typeof THREE);
            console.log('[Earth3D] 检查THREE.OrbitControls:', typeof THREE.OrbitControls);
            console.log('[Earth3D] 检查window.OrbitControls:', typeof window.OrbitControls);
            
            // 兼容不同的OrbitControls加载方式
            const OrbitControls = THREE.OrbitControls || window.OrbitControls;
            
            if (OrbitControls) {
                console.log('[Earth3D] ✓ OrbitControls已找到，开始初始化...');
                try {
                    const canvas = this.renderer.domElement;
                    console.log('[Earth3D] Canvas元素:', canvas);
                    console.log('[Earth3D] Canvas尺寸:', canvas.width, 'x', canvas.height);
                    console.log('[Earth3D] Canvas样式:', window.getComputedStyle(canvas).pointerEvents);
                    
                    this.controls = new OrbitControls(this.camera, canvas);
                    
                    // 确保canvas可以接收鼠标事件
                    canvas.style.touchAction = 'none';
                    canvas.style.userSelect = 'none';
                    canvas.style.pointerEvents = 'auto';
                    canvas.style.cursor = 'grab';
                    
                    // 检查是否有元素遮挡
                    const rect = canvas.getBoundingClientRect();
                    console.log('[Earth3D] Canvas位置:', rect);
                    
                    // 启用阻尼，让操作更流畅
                    this.controls.enableDamping = true;
                    this.controls.dampingFactor = 0.05;
                    // 设置缩放范围
                    this.controls.minDistance = 5;
                    this.controls.maxDistance = 50;
                    // 启用鼠标拖拽旋转
                    this.controls.enableRotate = true;
                    // 启用鼠标滚轮缩放
                    this.controls.enableZoom = true;
                    // 启用鼠标右键平移
                    this.controls.enablePan = true;
                    // 设置旋转速度
                    this.controls.rotateSpeed = 1.0;
                    // 设置缩放速度
                    this.controls.zoomSpeed = 1.0;
                    // 禁用键盘控制（避免与自定义键盘控制冲突）
                    this.controls.enableKeys = false;
                    
                    // 添加鼠标事件测试
                    canvas.addEventListener('mousedown', (e) => {
                        console.log('[Earth3D] 鼠标按下事件触发！按钮:', e.button, '位置:', e.clientX, e.clientY);
                    }, { once: true });
                    
                    canvas.addEventListener('wheel', (e) => {
                        console.log('[Earth3D] 滚轮事件触发！', e.deltaY);
                    }, { once: true });
                    
                    console.log('[Earth3D] ✓ 轨道控制器初始化完成');
                    console.log('[Earth3D] - enableRotate:', this.controls.enableRotate);
                    console.log('[Earth3D] - enableZoom:', this.controls.enableZoom);
                    console.log('[Earth3D] - enablePan:', this.controls.enablePan);
                    console.log('[Earth3D] - domElement:', this.controls.domElement);
                    console.log('[Earth3D] - object:', this.controls.object);
                    
                    // 验证控制器是否正常工作
                    setTimeout(() => {
                        if (this.controls) {
                            console.log('[Earth3D] 控制器状态验证:');
                            console.log('[Earth3D] - 目标:', this.controls.target);
                            console.log('[Earth3D] - 相机位置:', this.camera.position);
                        }
                    }, 1000);
                    
                    return true;
                } catch (error) {
                    console.error('[Earth3D] OrbitControls初始化失败:', error);
                    console.error('[Earth3D] 错误堆栈:', error.stack);
                    return false;
                }
            } else {
                if (attempts < maxAttempts) {
                    const delay = Math.min(100 * attempts, 1000);
                    console.log(`[Earth3D] OrbitControls未找到，${delay}ms后重试...`);
                    setTimeout(tryInit, delay);
                } else {
                    console.error('[Earth3D] ✗ OrbitControls未加载！');
                    console.error('[Earth3D] 请检查CDN链接是否正确');
                    alert('OrbitControls未加载，鼠标控制将不可用。请检查浏览器控制台查看详细信息。');
                }
                return false;
            }
        };
        
        // 延迟一点再开始，确保DOM和脚本都加载完成
        setTimeout(() => {
            tryInit();
        }, 100);
    }

    // 经纬度转3D坐标
    latLonToPosition(lat, lon, radius = 5) {
        const phi = (90 - lat) * (Math.PI / 180);
        const theta = (lon + 180) * (Math.PI / 180);
        
        const x = -radius * Math.sin(phi) * Math.cos(theta);
        const y = radius * Math.cos(phi);
        const z = radius * Math.sin(phi) * Math.sin(theta);
        
        return new THREE.Vector3(x, y, z);
    }

    // 定位到指定经纬度
    focusOnLocation(lat, lon, distance = 5.5, duration = 2000) {
        console.log(`[Earth3D] 定位到: 纬度 ${lat}, 经度 ${lon}, 距离 ${distance}`);
        
        // 计算目标位置（地球表面）
        const targetPosition = this.latLonToPosition(lat, lon, 5);
        
        // 计算相机位置（从目标位置向外偏移）
        const direction = targetPosition.clone().normalize();
        const cameraPosition = targetPosition.clone().add(direction.multiplyScalar(distance));
        
        // 保存起始位置
        const startPosition = this.camera.position.clone();
        const startTarget = this.controls ? this.controls.target.clone() : new THREE.Vector3(0, 0, 0);
        
        // 目标相机位置和目标点
        const targetCameraPos = cameraPosition;
        const targetLookAt = targetPosition;
        
        // 动画时间
        const startTime = Date.now();
        
        const animate = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            
            // 使用缓动函数（easeOutCubic）
            const easeProgress = 1 - Math.pow(1 - progress, 3);
            
            // 插值相机位置
            this.camera.position.lerpVectors(startPosition, targetCameraPos, easeProgress);
            
            // 插值目标点
            const currentTarget = new THREE.Vector3();
            currentTarget.lerpVectors(startTarget, targetLookAt, easeProgress);
            
            if (this.controls) {
                this.controls.target.copy(currentTarget);
                this.controls.update();
            } else {
                this.camera.lookAt(currentTarget);
            }
            
            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                console.log('[Earth3D] ✓ 定位完成');
                // 如果使用瓦片系统，更新可见瓦片（使用高缩放级别以查看细节）
                if (this.useTileSystem && this.tileLoader) {
                    // 根据距离计算缩放级别，距离越近缩放级别越高
                    // 5.1的距离对应约17-18级缩放（可以看到建筑物细节）
                    const zoom = Math.max(16, Math.min(18, 18 - Math.log2(Math.max(distance / 5, 0.05))));
                    console.log(`[Earth3D] 更新瓦片，缩放级别: ${zoom.toFixed(2)} (距离: ${distance.toFixed(2)})`);
                    this.tileLoader.updateVisibleTiles(this.camera, zoom, this.mapType).catch(err => {
                        console.error('[Earth3D] 瓦片更新错误:', err);
                    });
                }
            }
        };
        
        animate();
    }

    setupControls() {
        // 重置视角
        const resetViewBtn = document.getElementById('reset-view');
        if (resetViewBtn) {
            resetViewBtn.addEventListener('click', () => {
                this.camera.position.set(0, 0, 15);
                this.camera.lookAt(0, 0, 0);
                if (this.controls) {
                    this.controls.reset();
                }
            });
        }

        // 定位到天安门
        const focusTiananmenBtn = document.getElementById('focus-tiananmen');
        if (focusTiananmenBtn) {
            focusTiananmenBtn.addEventListener('click', () => {
                // 天安门坐标：纬度 39.9042, 经度 116.3974
                // 使用较近的距离以便放大查看（5.1表示非常接近）
                console.log('[Earth3D] 定位到天安门...');
                
                // 如果未启用瓦片系统，自动启用以获得更清晰的视图
                if (!this.useTileSystem) {
                    console.log('[Earth3D] 自动启用瓦片模式以获得更清晰的卫星图');
                    this.useTileSystem = true;
                    const toggleTileBtn = document.getElementById('toggle-tile-mode');
                    if (toggleTileBtn) {
                        toggleTileBtn.textContent = '🌍';
                        toggleTileBtn.title = '切换普通模式';
                    }
                    if (this.earth) {
                        this.earth.visible = false;
                    }
                }
                
                // 定位到天安门，使用较近的距离以便看到建筑物和道路
                // 距离5.05可以更清楚地看到建筑物细节
                this.focusOnLocation(39.9042, 116.3974, 5.05, 2000);
            });
        }

        // 显示/隐藏标记点
        const showMarkersCheckbox = document.getElementById('show-markers');
        if (showMarkersCheckbox) {
            showMarkersCheckbox.addEventListener('change', (e) => {
                this.markers.forEach(marker => {
                    marker.visible = e.target.checked;
                });
            });
        }

        // 显示/隐藏云层
        const showCloudsCheckbox = document.getElementById('show-clouds');
        if (showCloudsCheckbox) {
            showCloudsCheckbox.addEventListener('change', (e) => {
                if (this.clouds) {
                    this.clouds.visible = e.target.checked;
                }
            });
        }

        // 显示/隐藏建筑物
        const showBuildingsCheckbox = document.getElementById('show-buildings');
        if (showBuildingsCheckbox) {
            showBuildingsCheckbox.addEventListener('change', (e) => {
                this.buildings.forEach(building => {
                    building.visible = e.target.checked;
                });
            });
        }
    }


    setupKeyboardControls() {
        // 键盘按下
        document.addEventListener('keydown', (e) => {
            this.keys[e.key.toLowerCase()] = true;
        });

        // 键盘释放
        document.addEventListener('keyup', (e) => {
            this.keys[e.key.toLowerCase()] = false;
        });
    }

    setupMouseControls() {
        // 简化的鼠标控制（仅保留基础功能）
    }

    animate() {
        this.animationId = requestAnimationFrame(() => this.animate());

        // 键盘控制相机移动
        this.handleKeyboardMovement();

        // 更新控制器
        if (this.controls) {
            this.controls.update();
        }

        // 更新瓦片系统（限制更新频率）
        if (this.useTileSystem && this.tileLoader) {
            const distance = this.camera.position.length();
            // 计算缩放级别：距离越近，缩放级别越高（最高18级，对应约10米精度）
            const zoom = Math.max(1, Math.min(18, 18 - Math.log2(Math.max(distance / 5, 0.1))));
            this.currentZoom = zoom;
            
            // 节流更新（每10帧更新一次）
            if (!this.tileUpdateCounter) this.tileUpdateCounter = 0;
            this.tileUpdateCounter++;
            if (this.tileUpdateCounter >= 10) {
                this.tileUpdateCounter = 0;
                console.log(`[Earth3D] 触发瓦片更新检查 (距离: ${distance.toFixed(2)}, 缩放: ${zoom.toFixed(2)})`);
                this.tileLoader.updateVisibleTiles(this.camera, zoom, this.mapType).catch(err => {
                    console.error('[Earth3D] 瓦片更新错误:', err);
                });
            }
        }

        // 渲染场景
        this.renderer.render(this.scene, this.camera);
    }

    handleKeyboardMovement() {
        const moveDistance = this.moveSpeed * 0.1;
        const rotateAngle = 0.02;

        // WASD移动
        if (this.keys['w']) {
            this.camera.position.add(this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(moveDistance));
        }
        if (this.keys['s']) {
            this.camera.position.add(this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(-moveDistance));
        }
        if (this.keys['a']) {
            const right = new THREE.Vector3();
            this.camera.getWorldDirection(right);
            right.cross(this.camera.up).normalize();
            this.camera.position.add(right.multiplyScalar(-moveDistance));
        }
        if (this.keys['d']) {
            const right = new THREE.Vector3();
            this.camera.getWorldDirection(right);
            right.cross(this.camera.up).normalize();
            this.camera.position.add(right.multiplyScalar(moveDistance));
        }

        // Q/E上下移动
        if (this.keys['q']) {
            this.camera.position.y += moveDistance;
        }
        if (this.keys['e']) {
            this.camera.position.y -= moveDistance;
        }

        // 方向键旋转地球
        if (this.keys['arrowup']) {
            if (this.earth) this.earth.rotation.x += rotateAngle;
        }
        if (this.keys['arrowdown']) {
            if (this.earth) this.earth.rotation.x -= rotateAngle;
        }
        if (this.keys['arrowleft']) {
            if (this.earth) this.earth.rotation.y += rotateAngle;
        }
        if (this.keys['arrowright']) {
            if (this.earth) this.earth.rotation.y -= rotateAngle;
        }
    }

    onWindowResize() {
        const container = document.getElementById('canvas-container');
        const width = container.clientWidth;
        const height = container.clientHeight;

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }

    setupToolbar() {
        // 2D/3D切换
        const toggle2D3DBtn = document.getElementById('toggle-2d3d');
        if (toggle2D3DBtn) {
            toggle2D3DBtn.addEventListener('click', () => {
                this.is3DMode = !this.is3DMode;
                toggle2D3DBtn.textContent = this.is3DMode ? '3D' : '2D';
                if (this.controls) {
                    this.controls.enableRotate = this.is3DMode;
                }
            });
        }

        // 切换瓦片模式
        const toggleTileBtn = document.getElementById('toggle-tile-mode');
        if (toggleTileBtn) {
            toggleTileBtn.textContent = this.useTileSystem ? '🌍' : '🖼️';
            toggleTileBtn.title = this.useTileSystem ? '切换普通模式' : '切换瓦片模式（10米精度）';
            
            toggleTileBtn.addEventListener('click', () => {
                this.useTileSystem = !this.useTileSystem;
                toggleTileBtn.textContent = this.useTileSystem ? '🌍' : '🖼️';
                toggleTileBtn.title = this.useTileSystem ? '切换普通模式' : '切换瓦片模式（10米精度）';
                
                console.log(`[Earth3D] 切换模式: ${this.useTileSystem ? '瓦片模式' : '普通模式'}`);
                
                if (this.useTileSystem) {
                    if (this.earth) {
                        console.log('[Earth3D] 隐藏普通地球');
                        this.earth.visible = false;
                    }
                    if (this.tileLoader) {
                        const distance = this.camera.position.length();
                        const zoom = Math.max(1, Math.min(18, 18 - Math.log2(Math.max(distance / 5, 0.1))));
                        console.log(`[Earth3D] 切换到瓦片模式，开始加载瓦片 (缩放: ${zoom.toFixed(2)})`);
                        this.tileLoader.updateVisibleTiles(this.camera, zoom, this.mapType);
                    }
                } else {
                    if (this.earth) {
                        console.log('[Earth3D] 显示普通地球');
                        this.earth.visible = true;
                    }
                    if (this.tileLoader) {
                        console.log('[Earth3D] 清除所有瓦片');
                        this.tileLoader.clear();
                    }
                }
            });
        }
    }
}

// 初始化应用
window.addEventListener('DOMContentLoaded', () => {
    console.log('[App] DOM内容已加载，开始初始化应用...');
    
    const loading = document.getElementById('loading');
    if (loading) {
        loading.classList.add('show');
        console.log('[App] 显示加载提示');
    } else {
        console.warn('[App] 警告: 未找到loading元素');
    }
    
    try {
        setTimeout(() => {
            console.log('[App] 开始创建Earth3D实例...');
            const earth3D = new Earth3D();
            console.log('[App] ✓ Earth3D实例创建成功');
            
            if (loading) {
                loading.classList.remove('show');
                console.log('[App] 隐藏加载提示');
            }
        }, 500);
    } catch (error) {
        console.error('[App] ✗ 初始化失败:', error);
        if (loading) {
            loading.classList.remove('show');
            loading.textContent = '加载失败，请刷新页面';
            loading.style.color = '#ff0000';
        }
    }
});

