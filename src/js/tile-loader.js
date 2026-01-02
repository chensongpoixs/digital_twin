// 地图瓦片加载系统
class TileLoader {
    constructor(scene, earthRadius = 5) {
        console.log('[TileLoader] 初始化瓦片加载系统');
        console.log('[TileLoader] 地球半径:', earthRadius);
        
        this.scene = scene;
        this.earthRadius = earthRadius;
        this.tiles = new Map();
        this.loadingTiles = new Set();
        this.tileCache = new Map();
        this.maxZoom = 18; // 最大缩放级别（对应约10米精度）
        this.minZoom = 1;
        
        // 中国边界范围
        this.chinaBounds = {
            minLat: 18.0,
            maxLat: 54.0,
            minLon: 73.0,
            maxLon: 135.0
        };
        
        console.log('[TileLoader] 中国边界范围:', this.chinaBounds);
        console.log('[TileLoader] 缩放级别范围:', this.minZoom, '-', this.maxZoom);
    }

    // 经纬度转瓦片坐标
    latLonToTile(lat, lon, zoom) {
        const n = Math.pow(2, zoom);
        const x = Math.floor((lon + 180) / 360 * n);
        const latRad = lat * Math.PI / 180;
        const y = Math.floor((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n);
        return { x, y, z: zoom };
    }

    // 瓦片坐标转经纬度范围
    tileToLatLon(x, y, z) {
        const n = Math.pow(2, z);
        const lonMin = (x / n) * 360 - 180;
        const lonMax = ((x + 1) / n) * 360 - 180;
        const latMin = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 1) / n))) * 180 / Math.PI;
        const latMax = Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
        return { latMin, latMax, lonMin, lonMax };
    }

    // 检查瓦片是否在中国范围内（包括北京天安门区域）
    isTileInChina(x, y, z) {
        const bounds = this.tileToLatLon(x, y, z);
        // 扩展范围以确保包含北京天安门（39.9042, 116.3974）
        const extendedBounds = {
            minLat: 15.0,  // 稍微扩展以包含更多区域
            maxLat: 55.0,
            minLon: 70.0,
            maxLon: 140.0
        };
        return bounds.latMax >= extendedBounds.minLat &&
               bounds.latMin <= extendedBounds.maxLat &&
               bounds.lonMax >= extendedBounds.minLon &&
               bounds.lonMin <= extendedBounds.maxLon;
    }

    // 获取瓦片URL（使用真实卫星地图服务，多个备用源）
    getTileUrl(x, y, z, type = 'normal') {
        if (type === 'satellite') {
            // 使用多个卫星图服务作为备用
            const servers = [
                `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
                `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
                `https://basemaps.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`
            ];
            // 返回第一个URL，如果失败会在loadTile中处理
            return servers[0];
        } else if (type === 'terrain') {
            // 使用OpenTopoMap地形图
            return `https://${['a', 'b', 'c'][(x + y + z) % 3]}.tile.opentopomap.org/${z}/${x}/${y}.png`;
        } else {
            // 使用OpenStreetMap
            const servers = ['a', 'b', 'c'];
            const server = servers[(x + y + z) % servers.length];
            return `https://${server}.tile.openstreetmap.org/${z}/${x}/${y}.png`;
        }
    }

    // 加载单个瓦片
    async loadTile(x, y, z, type = 'normal') {
        const tileKey = `${z}/${x}/${y}`;
        
        console.log(`[TileLoader] 开始加载瓦片: ${tileKey}, 类型: ${type}`);
        
        // 检查缓存
        if (this.tileCache.has(tileKey)) {
            console.log(`[TileLoader] 瓦片 ${tileKey} 从缓存加载`);
            return this.tileCache.get(tileKey);
        }

        // 检查是否正在加载
        if (this.loadingTiles.has(tileKey)) {
            console.log(`[TileLoader] 瓦片 ${tileKey} 正在加载中，跳过`);
            return null;
        }

        // 检查是否在中国范围内
        if (!this.isTileInChina(x, y, z)) {
            console.log(`[TileLoader] 瓦片 ${tileKey} 不在中国范围内，跳过`);
            return null;
        }

        this.loadingTiles.add(tileKey);
        console.log(`[TileLoader] 当前加载中的瓦片数量: ${this.loadingTiles.size}`);

        try {
            const url = this.getTileUrl(x, y, z, type);
            console.log(`[TileLoader] 请求瓦片URL: ${url}`);
            
            const startTime = Date.now();
            const texture = await this.loadTextureWithFallback(url, tileKey, type, x, y, z);

            if (texture) {
                this.tileCache.set(tileKey, texture);
                this.loadingTiles.delete(tileKey);
                console.log(`[TileLoader] 瓦片 ${tileKey} 已添加到缓存，当前缓存数量: ${this.tileCache.size}`);
                return texture;
            } else {
                // 如果所有URL都失败，创建一个占位纹理（避免黑色）
                console.warn(`[TileLoader] 所有URL都失败，创建占位纹理: ${tileKey}`);
                const placeholderTexture = this.createPlaceholderTexture();
                this.tileCache.set(tileKey, placeholderTexture);
                this.loadingTiles.delete(tileKey);
                return placeholderTexture;
            }
        } catch (error) {
            this.loadingTiles.delete(tileKey);
            console.error(`[TileLoader] 瓦片 ${tileKey} 加载异常:`, error);
            // 创建占位纹理避免黑色
            const placeholderTexture = this.createPlaceholderTexture();
            return placeholderTexture;
        }
    }

    // 使用多个备用URL加载纹理
    async loadTextureWithFallback(url, tileKey, type, x, y, z) {
        const fallbackUrls = [];
        
        if (type === 'satellite') {
            // 多个Esri服务器
            fallbackUrls.push(
                `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
                `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
                `https://basemaps.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
                // 备用：使用OpenStreetMap作为最后选择
                `https://${['a', 'b', 'c'][(x + y + z) % 3]}.tile.openstreetmap.org/${z}/${x}/${y}.png`
            );
        } else {
            fallbackUrls.push(url);
        }

        for (let i = 0; i < fallbackUrls.length; i++) {
            const currentUrl = fallbackUrls[i];
            try {
                const texture = await new Promise((resolve, reject) => {
                    const loader = new THREE.TextureLoader();
                    const timeout = setTimeout(() => {
                        reject(new Error('加载超时'));
                    }, 10000); // 10秒超时
                    
                    loader.load(
                        currentUrl,
                        (texture) => {
                            clearTimeout(timeout);
                            console.log(`[TileLoader] ✓ 瓦片 ${tileKey} 从URL ${i + 1} 加载成功`);
                            texture.wrapS = THREE.ClampToEdgeWrapping;
                            texture.wrapT = THREE.ClampToEdgeWrapping;
                            texture.minFilter = THREE.LinearFilter;
                            texture.magFilter = THREE.LinearFilter;
                            resolve(texture);
                        },
                        undefined,
                        (error) => {
                            clearTimeout(timeout);
                            console.warn(`[TileLoader] URL ${i + 1} 加载失败: ${currentUrl}`, error);
                            reject(error);
                        }
                    );
                });
                return texture;
            } catch (error) {
                console.warn(`[TileLoader] 尝试URL ${i + 1} 失败，尝试下一个...`);
                if (i === fallbackUrls.length - 1) {
                    // 所有URL都失败了
                    return null;
                }
            }
        }
        return null;
    }

    // 创建占位纹理（避免黑色）
    createPlaceholderTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        
        // 创建灰色占位纹理
        ctx.fillStyle = '#333333';
        ctx.fillRect(0, 0, 256, 256);
        
        // 添加网格线
        ctx.strokeStyle = '#555555';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 8; i++) {
            const pos = (i * 256) / 8;
            ctx.beginPath();
            ctx.moveTo(pos, 0);
            ctx.lineTo(pos, 256);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, pos);
            ctx.lineTo(256, pos);
            ctx.stroke();
        }
        
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        return texture;
    }

    // 创建3D地形瓦片（包含建筑物和道路）
    createTerrainTile(x, y, z, texture) {
        const tileKey = `${z}/${x}/${y}`;
        console.log(`[TileLoader] 创建3D地形瓦片: ${tileKey}`);
        
        const bounds = this.tileToLatLon(x, y, z);
        const latCenter = (bounds.latMin + bounds.latMax) / 2;
        const lonCenter = (bounds.lonMin + bounds.lonMax) / 2;
        
        console.log(`[TileLoader] 瓦片 ${tileKey} 经纬度范围:`, {
            lat: `${bounds.latMin.toFixed(4)}° - ${bounds.latMax.toFixed(4)}°`,
            lon: `${bounds.lonMin.toFixed(4)}° - ${bounds.lonMax.toFixed(4)}°`,
            center: `${latCenter.toFixed(4)}°, ${lonCenter.toFixed(4)}°`
        });

        // 创建瓦片组（包含地形、建筑物、道路）
        const tileGroup = new THREE.Group();

        // 根据缩放级别调整细分程度（高精度时使用更多细分）
        const segments = z >= 15 ? 64 : z >= 12 ? 32 : 16;
        console.log(`[TileLoader] 瓦片 ${tileKey} 使用 ${segments}x${segments} 细分网格`);
        const geometry = new THREE.PlaneGeometry(1, 1, segments, segments);
        
        // 添加高度数据（使用改进的噪声函数）
        const positions = geometry.attributes.position.array;
        for (let i = 0; i < positions.length; i += 3) {
            const u = positions[i];
            const v = positions[i + 1];
            const lat = bounds.latMin + (v + 0.5) * (bounds.latMax - bounds.latMin);
            const lon = bounds.lonMin + (u + 0.5) * (bounds.lonMax - bounds.lonMin);
            
            // 使用改进的地形高度函数
            const height = this.getTerrainHeight(u, v, lat, lon, z);
            positions[i + 2] = height * 0.01; // 缩放高度（转换为相对于地球半径的比例）
        }
        geometry.attributes.position.needsUpdate = true;
        geometry.computeVertexNormals();

        // 创建材质（确保纹理存在，否则使用占位纹理）
        if (!texture || !texture.image) {
            console.warn(`[TileLoader] 瓦片 ${tileKey} 纹理无效，使用占位纹理`);
            texture = this.createPlaceholderTexture();
        }
        
        const material = new THREE.MeshPhongMaterial({
            map: texture,
            side: THREE.DoubleSide,
            shininess: 30,
            specular: new THREE.Color(0x111111),
            // 如果纹理加载失败，使用基础颜色避免黑色
            color: 0x666666,
            transparent: false,
            opacity: 1.0
        });

        const mesh = new THREE.Mesh(geometry, material);
        
        // 将平面转换为球面
        console.log(`[TileLoader] 将瓦片 ${tileKey} 平面转换为球面`);
        this.planeToSphere(mesh, bounds, this.earthRadius);
        
        tileGroup.add(mesh);

        // 在高缩放级别时添加建筑物和道路
        if (z >= 15) {
            console.log(`[TileLoader] 高缩放级别 (${z})，添加建筑物和道路`);
            this.addBuildingsAndRoads(tileGroup, bounds, z);
        }
        
        console.log(`[TileLoader] ✓ 3D地形瓦片 ${tileKey} 创建完成`);
        return tileGroup;
    }

    // 添加建筑物和道路
    addBuildingsAndRoads(group, bounds, zoom) {
        const latCenter = (bounds.latMin + bounds.latMax) / 2;
        const lonCenter = (bounds.lonMin + bounds.lonMax) / 2;
        
        // 检查是否在北京区域（39.9°N, 116.4°E附近）
        const isBeijingArea = latCenter >= 39.7 && latCenter <= 40.1 && 
                              lonCenter >= 116.2 && lonCenter <= 116.6;
        
        if (isBeijingArea) {
            console.log(`[TileLoader] 检测到北京区域，生成建筑物和道路`);
            
            // 生成道路网络
            this.generateRoads(group, bounds, zoom);
            
            // 生成建筑物
            this.generateBuildings(group, bounds, zoom);
        }
    }

    // 生成道路网络
    generateRoads(group, bounds, zoom) {
        const latCenter = (bounds.latMin + bounds.latMax) / 2;
        const lonCenter = (bounds.lonMin + bounds.lonMax) / 2;
        
        // 创建道路材质
        const roadMaterial = new THREE.LineBasicMaterial({
            color: 0x666666,
            linewidth: 2,
            opacity: 0.8,
            transparent: true
        });
        
        // 生成网格状道路（模拟城市街道）
        const gridSize = zoom >= 17 ? 8 : 6; // 高缩放级别时更多道路
        const latStep = (bounds.latMax - bounds.latMin) / gridSize;
        const lonStep = (bounds.lonMax - bounds.lonMin) / gridSize;
        
        // 横向道路（东西向）
        for (let i = 1; i < gridSize; i++) {
            const lat = bounds.latMin + i * latStep;
            const points = [];
            
            for (let j = 0; j <= gridSize; j++) {
                const lon = bounds.lonMin + j * lonStep;
                const pos = this.latLonToSpherePosition(lat, lon, this.earthRadius);
                points.push(pos);
            }
            
            if (points.length > 1) {
                const geometry = new THREE.BufferGeometry().setFromPoints(points);
                const line = new THREE.Line(geometry, roadMaterial);
                group.add(line);
            }
        }
        
        // 纵向道路（南北向）
        for (let i = 1; i < gridSize; i++) {
            const lon = bounds.lonMin + i * lonStep;
            const points = [];
            
            for (let j = 0; j <= gridSize; j++) {
                const lat = bounds.latMin + j * latStep;
                const pos = this.latLonToSpherePosition(lat, lon, this.earthRadius);
                points.push(pos);
            }
            
            if (points.length > 1) {
                const geometry = new THREE.BufferGeometry().setFromPoints(points);
                const line = new THREE.Line(geometry, roadMaterial);
                group.add(line);
            }
        }
    }

    // 生成建筑物
    generateBuildings(group, bounds, zoom) {
        const buildingCount = zoom >= 17 ? 50 : 30; // 高缩放级别时更多建筑物
        
        for (let i = 0; i < buildingCount; i++) {
            // 随机位置
            const lat = bounds.latMin + Math.random() * (bounds.latMax - bounds.latMin);
            const lon = bounds.lonMin + Math.random() * (bounds.lonMax - bounds.lonMin);
            
            // 随机建筑物高度（5-30层）
            const floors = Math.floor(Math.random() * 25) + 5;
            const height = floors * 0.03; // 每层约0.03单位高度
            
            // 随机建筑物大小
            const width = 0.02 + Math.random() * 0.03;
            const depth = 0.02 + Math.random() * 0.03;
            
            // 创建建筑物
            const building = this.createBuilding3D(lat, lon, width, depth, height, floors);
            if (building) {
                group.add(building);
            }
        }
    }

    // 创建3D建筑物
    createBuilding3D(lat, lon, width, depth, height, floors) {
        const geometry = new THREE.BoxGeometry(width, height, depth);
        
        // 根据楼层数选择颜色
        let color = 0x888888;
        if (floors >= 20) {
            color = 0x666666; // 高楼深色
        } else if (floors >= 10) {
            color = 0x777777; // 中楼中色
        } else {
            color = 0x999999; // 低楼浅色
        }
        
        const material = new THREE.MeshPhongMaterial({
            color: color,
            emissive: 0x111111,
            specular: 0x111111,
            shininess: 10
        });
        
        const building = new THREE.Mesh(geometry, material);
        
        // 计算建筑物位置（在地球表面）
        const pos = this.latLonToSpherePosition(lat, lon, this.earthRadius);
        building.position.copy(pos);
        
        // 使建筑物垂直于地球表面
        const normal = pos.clone().normalize();
        building.lookAt(pos.clone().add(normal));
        building.rotateX(Math.PI / 2);
        
        // 将建筑物底部放在地球表面
        building.position.add(normal.multiplyScalar(height / 2));
        
        return building;
    }

    // 经纬度转球面位置
    latLonToSpherePosition(lat, lon, radius) {
        const phi = (90 - lat) * (Math.PI / 180);
        const theta = (lon + 180) * (Math.PI / 180);
        
        const x = -radius * Math.sin(phi) * Math.cos(theta);
        const y = radius * Math.cos(phi);
        const z = radius * Math.sin(phi) * Math.sin(theta);
        
        return new THREE.Vector3(x, y, z);
    }

    // 将平面转换为球面
    planeToSphere(mesh, bounds, radius) {
        const positions = mesh.geometry.attributes.position;
        const vertices = positions.array;
        
        for (let i = 0; i < vertices.length; i += 3) {
            const u = vertices[i];
            const v = vertices[i + 1];
            const height = vertices[i + 2];
            
            // 转换为经纬度（u和v在-0.5到0.5之间）
            const lat = bounds.latMin + (v + 0.5) * (bounds.latMax - bounds.latMin);
            const lon = bounds.lonMin + (u + 0.5) * (bounds.lonMax - bounds.lonMin);
            
            // 转换为3D坐标
            const phi = (90 - lat) * (Math.PI / 180);
            const theta = (lon + 180) * (Math.PI / 180);
            
            const r = radius + height;
            vertices[i] = -r * Math.sin(phi) * Math.cos(theta);
            vertices[i + 1] = r * Math.cos(phi);
            vertices[i + 2] = r * Math.sin(phi) * Math.sin(theta);
        }
        
        positions.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
    }

    // 获取地形高度（改进版，支持不同缩放级别）
    getTerrainHeight(u, v, lat, lon, zoom) {
        // 使用多层噪声函数生成更真实的地形
        let height = 0;
        
        // 基础地形（大尺度）
        height += Math.sin(lat * 0.1) * Math.cos(lon * 0.1) * 50;
        
        // 中等细节（中尺度）
        height += Math.sin(lat * 0.5) * Math.cos(lon * 0.5) * 20;
        
        // 精细细节（小尺度，高缩放级别时更明显）
        if (zoom >= 15) {
            height += Math.sin(lat * 2) * Math.cos(lon * 2) * 10;
            height += Math.sin(lat * 5) * Math.cos(lon * 5) * 5;
        }
        
        // 添加随机变化
        const noise = (Math.sin(u * 100) + Math.cos(v * 100)) * 0.5;
        height += noise * (zoom >= 16 ? 3 : 1);
        
        // 确保高度在合理范围内（0-200米）
        return Math.max(0, Math.min(200, height + 50));
    }

    // 更新可见瓦片（根据相机位置和缩放级别）
    async updateVisibleTiles(camera, zoom, type = 'normal') {
        console.log(`[TileLoader] ========== 开始更新可见瓦片 ==========`);
        console.log(`[TileLoader] 相机位置:`, camera.position);
        console.log(`[TileLoader] 原始缩放级别: ${zoom.toFixed(2)}`);
        
        // 计算当前缩放级别（10米精度对应约zoom 17-18）
        const currentZoom = Math.min(Math.max(Math.floor(zoom), this.minZoom), this.maxZoom);
        console.log(`[TileLoader] 当前缩放级别: ${currentZoom} (${currentZoom >= 15 ? '高精度' : currentZoom >= 12 ? '中精度' : '低精度'})`);
        
        // 计算相机指向的地球表面点
        const earthCenter = new THREE.Vector3(0, 0, 0);
        const cameraToCenter = earthCenter.clone().sub(camera.position);
        const distance = cameraToCenter.length();
        console.log(`[TileLoader] 相机到地球中心距离: ${distance.toFixed(2)}`);
        
        // 计算相机指向的经纬度
        const cameraPos = camera.position.clone().normalize();
        const lat = Math.asin(cameraPos.y) * 180 / Math.PI;
        const lon = Math.atan2(cameraPos.z, -cameraPos.x) * 180 / Math.PI;
        console.log(`[TileLoader] 相机指向位置: 纬度 ${lat.toFixed(4)}°, 经度 ${lon.toFixed(4)}°`);
        
        // 计算需要加载的瓦片范围
        const tilesToLoad = this.getTilesInView(camera, currentZoom, lat, lon);
        console.log(`[TileLoader] 需要加载的瓦片数量: ${tilesToLoad.length}`);
        console.log(`[TileLoader] 当前已加载瓦片数量: ${this.tiles.size}`);
        console.log(`[TileLoader] 当前缓存瓦片数量: ${this.tileCache.size}`);
        
        // 批量加载新瓦片（限制并发数）
        const loadPromises = [];
        const maxConcurrent = 10;
        let concurrent = 0;
        let newTilesCount = 0;
        let skippedTilesCount = 0;
        
        for (const tile of tilesToLoad) {
            const { x, y, z } = tile;
            const tileKey = `${z}/${x}/${y}`;
            
            if (!this.tiles.has(tileKey)) {
                if (concurrent < maxConcurrent) {
                    concurrent++;
                    newTilesCount++;
                    console.log(`[TileLoader] 计划加载新瓦片: ${tileKey} (${newTilesCount}/${tilesToLoad.length})`);
                    const promise = this.loadAndCreateTile(x, y, z, type).then(() => {
                        concurrent--;
                    });
                    loadPromises.push(promise);
                } else {
                    skippedTilesCount++;
                    console.log(`[TileLoader] 瓦片 ${tileKey} 等待加载（并发数已达上限）`);
                }
            } else {
                console.log(`[TileLoader] 瓦片 ${tileKey} 已存在，跳过`);
            }
        }
        
        if (skippedTilesCount > 0) {
            console.log(`[TileLoader] 因并发限制，${skippedTilesCount} 个瓦片将在下一轮加载`);
        }
        
        console.log(`[TileLoader] 开始批量加载 ${loadPromises.length} 个新瓦片...`);
        const loadStartTime = Date.now();
        
        // 等待所有瓦片加载完成
        await Promise.all(loadPromises);
        
        const loadTime = Date.now() - loadStartTime;
        console.log(`[TileLoader] ✓ 批量加载完成，耗时: ${loadTime}ms`);
        console.log(`[TileLoader] 当前已加载瓦片数量: ${this.tiles.size}`);
        
        // 移除不可见的瓦片
        const removedCount = this.removeInvisibleTiles(tilesToLoad);
        if (removedCount > 0) {
            console.log(`[TileLoader] 移除了 ${removedCount} 个不可见瓦片`);
        }
        
        console.log(`[TileLoader] ========== 更新可见瓦片完成 ==========`);
    }

    // 加载并创建瓦片
    async loadAndCreateTile(x, y, z, type) {
        const tileKey = `${z}/${x}/${y}`;
        console.log(`[TileLoader] 开始加载并创建瓦片: ${tileKey}`);
        
        const texture = await this.loadTile(x, y, z, type);
        // 即使纹理加载失败，也创建瓦片（使用占位纹理避免黑色）
        const finalTexture = texture || this.createPlaceholderTexture();
        const terrainTile = this.createTerrainTile(x, y, z, finalTexture);
        terrainTile.userData = { x, y, z, type };
        this.tiles.set(tileKey, terrainTile);
        this.scene.add(terrainTile);
        if (texture) {
            console.log(`[TileLoader] ✓ 瓦片 ${tileKey} 已添加到场景`);
        } else {
            console.warn(`[TileLoader] ✗ 瓦片 ${tileKey} 纹理加载失败，使用占位纹理`);
        }
    }

    // 获取视野内的瓦片
    getTilesInView(camera, zoom, centerLat, centerLon) {
        const tiles = [];
        
        // 根据缩放级别和相机距离计算需要加载的瓦片范围
        const distance = camera.position.length();
        const fov = camera.fov * Math.PI / 180;
        const visibleRadius = Math.tan(fov / 2) * distance / this.earthRadius;
        
        // 计算需要加载的瓦片数量（根据视野角度）
        const range = Math.ceil(visibleRadius * Math.pow(2, zoom) / Math.PI);
        const maxRange = Math.min(range, 8); // 限制最大范围，避免加载过多瓦片
        
        console.log(`[TileLoader] 视野半径: ${visibleRadius.toFixed(4)}, 计算范围: ${range}, 限制范围: ${maxRange}`);
        
        const centerTile = this.latLonToTile(centerLat, centerLon, zoom);
        console.log(`[TileLoader] 中心瓦片坐标: (${centerTile.x}, ${centerTile.y}, ${centerTile.z})`);
        
        let chinaTilesCount = 0;
        let outOfChinaCount = 0;
        
        for (let dx = -maxRange; dx <= maxRange; dx++) {
            for (let dy = -maxRange; dy <= maxRange; dy++) {
                const x = centerTile.x + dx;
                const y = centerTile.y + dy;
                if (this.isTileInChina(x, y, zoom)) {
                    tiles.push({ x, y, z: zoom });
                    chinaTilesCount++;
                } else {
                    outOfChinaCount++;
                }
            }
        }
        
        console.log(`[TileLoader] 视野内瓦片统计: 中国范围内 ${chinaTilesCount} 个, 范围外 ${outOfChinaCount} 个`);
        
        return tiles;
    }

    // 移除不可见的瓦片
    removeInvisibleTiles(visibleTiles) {
        const visibleKeys = new Set(visibleTiles.map(t => `${t.z}/${t.x}/${t.y}`));
        let removedCount = 0;
        
        for (const [key, tile] of this.tiles.entries()) {
            if (!visibleKeys.has(key)) {
                console.log(`[TileLoader] 移除不可见瓦片: ${key}`);
                this.scene.remove(tile);
                tile.geometry.dispose();
                if (tile.material.map) tile.material.map.dispose();
                tile.material.dispose();
                this.tiles.delete(key);
                removedCount++;
            }
        }
        
        return removedCount;
    }

    // 清除所有瓦片
    clear() {
        console.log(`[TileLoader] ========== 清除所有瓦片 ==========`);
        console.log(`[TileLoader] 当前瓦片数量: ${this.tiles.size}`);
        console.log(`[TileLoader] 当前缓存数量: ${this.tileCache.size}`);
        
        let removedCount = 0;
        for (const [key, tile] of this.tiles.entries()) {
            this.scene.remove(tile);
            tile.geometry.dispose();
            if (tile.material.map) tile.material.map.dispose();
            tile.material.dispose();
            removedCount++;
        }
        
        this.tiles.clear();
        this.tileCache.clear();
        this.loadingTiles.clear();
        
        console.log(`[TileLoader] ✓ 已清除 ${removedCount} 个瓦片`);
        console.log(`[TileLoader] ========== 清除完成 ==========`);
    }
}

