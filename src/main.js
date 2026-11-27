import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'

// Cesium ion token from .env (VITE_CESIUM_ION_TOKEN). Left empty in the cloud, where a proxy adds it.
Cesium.Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_ION_TOKEN || undefined

const KAUNAS = { lon: 23.9120, lat: 54.8972 }

const viewer = new Cesium.Viewer('globe', {
  baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
  navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: false,
  terrain: Cesium.Terrain.fromWorldTerrain(),
  // Copernicus Sentinel-2 imagery (Cesium ion asset 3954) as the base map
  baseLayer: Cesium.ImageryLayer.fromProviderAsync(Cesium.IonImageryProvider.fromAssetId(3954)),
})
viewer.scene.primitives.add(await Cesium.createOsmBuildingsAsync())
viewer.camera.setView({
  destination: Cesium.Cartesian3.fromDegrees(KAUNAS.lon, KAUNAS.lat - 0.025, 2200),
  orientation: { heading: 0, pitch: Cesium.Math.toRadians(-35), roll: 0 },
})
document.getElementById('status').textContent = 'Kaunas · no phones connected yet'
