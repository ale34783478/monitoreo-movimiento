import { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

const emptyResults = {
  position: 0,
  velocity: 0,
  acceleration: 0,
  distance: 0,
  movement: "Sin clasificar",
  error: null,
};

function App() {
  const videoRef = useRef(null);
  const cameraVideoRef = useRef(null);
  const canvasRef = useRef(null);

  const cameraStreamRef = useRef(null);
  const animationRef = useRef(null);
  const cameraStartedAtRef = useRef(null);
  const lastPointRef = useRef(null);
  const initialPointRef = useRef(null);
  const cameraDataRef = useRef([]);
  const selectedPointRef = useRef(null);

  const cameraActiveRef = useRef(false);
  const trackingActiveRef = useRef(false);
  const selectedColorRef = useRef({ r: 255, g: 0, b: 0 });
  const thresholdRef = useRef(70);
  const pixelsPerMeterRef = useRef(100);
  const currentMediaTimeRef = useRef(null);
  const videoFirstFrameReadyRef = useRef(false);

  const [mode, setMode] = useState("video");
  const [theme, setTheme] = useState("light");
  const [videoUrl, setVideoUrl] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [trackingActive, setTrackingActive] = useState(false);
  const [hasSelectedObject, setHasSelectedObject] = useState(false);
  const [videoEnded, setVideoEnded] = useState(false);
  const [selectedColor, setSelectedColor] = useState({ r: 255, g: 0, b: 0 });
  const [threshold, setThreshold] = useState(70);
  const [pixelsPerMeter, setPixelsPerMeter] = useState(100);

  const [cameraData, setCameraData] = useState([]);
  const [simulationData, setSimulationData] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);

  const [formData, setFormData] = useState({
    movementType: "mruv",
    initialPosition: "",
    finalPosition: "",
    initialVelocity: "",
    finalVelocity: "",
    acceleration: "",
    totalTime: "",
    interval: "1",
    theoreticalValue: "",
  });

  const [results, setResults] = useState(emptyResults);

  const activeData = mode === "simulation" ? simulationData : cameraData;
  const recordsPerPage = 10;
  const totalPages = Math.ceil(activeData.length / recordsPerPage) || 1;

  const paginatedData = activeData.slice(
    (currentPage - 1) * recordsPerPage,
    currentPage * recordsPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [mode, activeData.length]);

  const chartData = useMemo(() => {
    return {
      position: activeData.map((item) => ({ x: item.time, y: item.position })),
      velocity: activeData.map((item) => ({ x: item.time, y: item.velocity })),
      acceleration: activeData.map((item) => ({ x: item.time, y: item.acceleration })),
    };
  }, [activeData]);

  const resetTrackingState = ({ clearSelection = true } = {}) => {
    trackingActiveRef.current = false;
    cameraStartedAtRef.current = null;
    lastPointRef.current = null;
    initialPointRef.current = null;
    cameraDataRef.current = [];
    currentMediaTimeRef.current = null;

    if (clearSelection) {
      selectedPointRef.current = null;
      setHasSelectedObject(false);
    }

    setTrackingActive(false);
    setCameraData([]);
    setResults(emptyResults);
    setCurrentPage(1);
  };

  const clearAllMotionData = () => {
    resetTrackingState({ clearSelection: true });
    setSimulationData([]);
    setResults(emptyResults);
  };

  const handleModeChange = (selectedMode) => {
    stopTracking();
    clearAllMotionData();

    if (selectedMode !== "camera") {
      stopCamera();
    }

    if (selectedMode !== "video") {
      setVideoUrl("");
      videoFirstFrameReadyRef.current = false;
    }

    if (videoRef.current) {
      videoRef.current.pause();
    }

    setMode(selectedMode);
  };

  const handleVideoUpload = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    stopCamera();
    resetTrackingState({ clearSelection: true });
    videoFirstFrameReadyRef.current = false;

    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setCameraActive(false);
    cameraActiveRef.current = false;
    setVideoEnded(false);
  };

  const showLoadedVideoFirstFrame = () => {
    const video = videoRef.current;

    if (!video) return;

    video.pause();

    if (!videoFirstFrameReadyRef.current && video.duration && video.duration > 0) {
      videoFirstFrameReadyRef.current = true;
      video.currentTime = Math.min(0.01, video.duration);
      return;
    }

    setTimeout(() => {
      drawCameraFrame();
    }, 100);
  };

  const playLoadedVideo = () => {
    if (!videoRef.current || !trackingActiveRef.current) return;

    videoRef.current.play();
    drawCameraFrame();
  };

  const pauseLoadedVideo = () => {
    if (!videoRef.current) return;

    videoRef.current.pause();
  };

  const restartLoadedVideo = () => {
    const video = videoRef.current;

    if (!video) return;

    stopTracking();
    resetTrackingState({ clearSelection: true });
    setVideoEnded(false);

    video.pause();
    videoFirstFrameReadyRef.current = false;

    if (video.duration && video.duration > 0) {
      video.currentTime = Math.min(0.01, video.duration);
    }

    setTimeout(() => {
      drawCameraFrame();
    }, 150);
  };

  const clearVideoFlow = () => {
    stopTracking();
    resetTrackingState({ clearSelection: true });
    setVideoUrl("");
    videoFirstFrameReadyRef.current = false;

    const canvas = canvasRef.current;
    if (canvas) {
      const context = canvas.getContext("2d");
      context.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  const startCamera = async () => {
    try {
      stopCamera();
      resetTrackingState({ clearSelection: true });
      setVideoUrl("");

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      cameraStreamRef.current = stream;
      cameraActiveRef.current = true;

      setCameraActive(true);

      setTimeout(() => {
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          cameraVideoRef.current.play();
        }

        drawCameraFrame();
      }, 100);
    } catch (error) {
      alert("No se pudo acceder a la cámara. Revisa los permisos del navegador.");
      console.error(error);
    }
  };

  const stopCamera = () => {
    stopTracking();
    cameraActiveRef.current = false;

    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }

    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }

    setCameraActive(false);

    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
  };

  const startTracking = () => {
    const hasVideo = Boolean(videoRef.current && videoUrl);
    const hasCamera = cameraActiveRef.current;

    if (!hasVideo && !hasCamera) {
      alert("Primero activa la cámara o carga un video.");
      return;
    }

    if (!selectedPointRef.current) {
      alert("Primero haz clic sobre el objeto para seleccionar su color.");
      return;
    }

    trackingActiveRef.current = true;
    cameraStartedAtRef.current = performance.now();
    lastPointRef.current = null;
    initialPointRef.current = null;
    cameraDataRef.current = [];

    setCameraData([]);
    setTrackingActive(true);
    setResults({
      ...emptyResults,
      movement: hasCamera ? "Rastreo por cámara" : "Rastreo por video",
    });

    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }

    drawCameraFrame();
  };

  const stopTracking = () => {
    trackingActiveRef.current = false;
    setTrackingActive(false);
  };

  const clearCameraFlow = () => {
    resetTrackingState({ clearSelection: true });
  };

  const drawCameraFrame = () => {
    const canvas = canvasRef.current;
    const video = cameraActiveRef.current ? cameraVideoRef.current : videoRef.current;

    if (!video || !canvas) {
      animationRef.current = requestAnimationFrame(drawCameraFrame);
      return;
    }

    if (video.readyState < 2) {
      animationRef.current = requestAnimationFrame(drawCameraFrame);
      return;
    }

    const context = canvas.getContext("2d");
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 360;

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    context.clearRect(0, 0, width, height);
    context.drawImage(video, 0, 0, width, height);

    currentMediaTimeRef.current = cameraActiveRef.current ? null : video.currentTime;

    const canAnalyzeVideo = !cameraActiveRef.current && !video.paused && !video.ended;
    const canAnalyzeCamera = cameraActiveRef.current;

    if (trackingActiveRef.current && (canAnalyzeCamera || canAnalyzeVideo)) {
      analyzeCameraFrame(context, width, height);
    } else if (selectedPointRef.current) {
      drawSelectedPoint(context);
    }

    if (!cameraActiveRef.current && video.ended) {
      stopTracking();
      setVideoEnded(true);
    }

    animationRef.current = requestAnimationFrame(drawCameraFrame);
  };

  const drawSelectedPoint = (context) => {
    if (!selectedPointRef.current) return;

    context.beginPath();
    context.arc(
      selectedPointRef.current.x,
      selectedPointRef.current.y,
      12,
      0,
      Math.PI * 2
    );
    context.strokeStyle = "#facc15";
    context.lineWidth = 4;
    context.stroke();

    context.fillStyle = "#facc15";
    context.font = "16px Arial";
    context.fillText(
      "Punto seleccionado",
      selectedPointRef.current.x + 18,
      selectedPointRef.current.y
    );
  };

  const analyzeCameraFrame = (context, width, height) => {
    const imageData = context.getImageData(0, 0, width, height);
    const data = imageData.data;

    const color = selectedColorRef.current;
    const currentThreshold = thresholdRef.current;

    const referencePoint =
      lastPointRef.current || selectedPointRef.current || {
        x: width / 2,
        y: height / 2,
      };

    const searchRadius = 90;
    const startX = Math.max(0, Math.floor(referencePoint.x - searchRadius));
    const endX = Math.min(width, Math.floor(referencePoint.x + searchRadius));
    const startY = Math.max(0, Math.floor(referencePoint.y - searchRadius));
    const endY = Math.min(height, Math.floor(referencePoint.y + searchRadius));

    let totalX = 0;
    let totalY = 0;
    let totalWeight = 0;
    let totalPixels = 0;

    const step = 2;

    for (let y = startY; y < endY; y += step) {
      for (let x = startX; x < endX; x += step) {
        const index = (y * width + x) * 4;

        const r = data[index];
        const g = data[index + 1];
        const b = data[index + 2];

        const colorDistance = Math.sqrt(
          (r - color.r) ** 2 +
          (g - color.g) ** 2 +
          (b - color.b) ** 2
        );

        if (colorDistance <= currentThreshold) {
          const distanceToReference = Math.sqrt(
            (x - referencePoint.x) ** 2 + (y - referencePoint.y) ** 2
          );

          const weight =
            (currentThreshold - colorDistance + 1) / (distanceToReference + 1);

          totalX += x * weight;
          totalY += y * weight;
          totalWeight += weight;
          totalPixels++;
        }
      }
    }

    drawSelectedPoint(context);

    context.strokeStyle = "rgba(250, 204, 21, 0.35)";
    context.lineWidth = 2;
    context.strokeRect(startX, startY, endX - startX, endY - startY);

    if (totalPixels < 5 || totalWeight === 0) {
      context.fillStyle = "#facc15";
      context.font = "20px Arial";
      context.fillText("Objeto no detectado", 20, 35);
      return;
    }

    const centerX = totalX / totalWeight;
    const centerY = totalY / totalWeight;

    context.beginPath();
    context.arc(centerX, centerY, 20, 0, Math.PI * 2);
    context.strokeStyle = "#38bdf8";
    context.lineWidth = 5;
    context.stroke();

    context.fillStyle = "#e0f2fe";
    context.font = "18px Arial";
    context.fillText(`Detectado: ${totalPixels}px`, 20, 35);
    context.fillText(`x: ${centerX.toFixed(0)} px`, centerX + 25, centerY - 10);
    context.fillText(`y: ${centerY.toFixed(0)} px`, centerX + 25, centerY + 15);

    saveCameraPoint(centerX, centerY);
  };

  const saveCameraPoint = (x, y) => {
    const now = performance.now();
    let time;

    if (typeof currentMediaTimeRef.current === "number") {
      time = Number(currentMediaTimeRef.current.toFixed(2));
    } else {
      if (!cameraStartedAtRef.current) {
        cameraStartedAtRef.current = now;
      }

      time = Number(((now - cameraStartedAtRef.current) / 1000).toFixed(2));
    }

    const previous = lastPointRef.current;

    if (previous && time <= previous.time) return;
    if (previous && time - previous.time < 0.08) return;

    if (!initialPointRef.current) {
      initialPointRef.current = { x, y };
    }

    const initial = initialPointRef.current;
    const positionPixels = Math.sqrt((x - initial.x) ** 2 + (y - initial.y) ** 2);
    const positionMeters = positionPixels / Number(pixelsPerMeterRef.current || 100);

    let velocity = 0;
    let acceleration = 0;
    let distance = cameraDataRef.current.at(-1)?.distance || 0;

    if (previous) {
      const deltaTime = time - previous.time;
      const deltaPixels = Math.sqrt((x - previous.x) ** 2 + (y - previous.y) ** 2);
      const deltaMeters = deltaPixels / Number(pixelsPerMeterRef.current || 100);

      distance += deltaMeters;
      velocity = deltaMeters / deltaTime;
      acceleration = (velocity - previous.velocity) / deltaTime;
    }

    const point = {
      time,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      position: Number(positionMeters.toFixed(4)),
      velocity: Number(velocity.toFixed(4)),
      acceleration: Number(acceleration.toFixed(4)),
      distance: Number(distance.toFixed(4)),
    };

    lastPointRef.current = point;
    cameraDataRef.current = [...cameraDataRef.current, point];

    setCameraData(cameraDataRef.current);
    setResults({
      position: point.position,
      velocity: point.velocity,
      acceleration: point.acceleration,
      distance: point.distance,
      movement: classifyCameraMovement(cameraDataRef.current),
      error: null,
    });
  };

  const classifyCameraMovement = (data) => {
    if (data.length < 8) return "Analizando...";

    const lastValues = data.slice(-8);
    const avgAcceleration =
      lastValues.reduce((sum, item) => sum + Math.abs(item.acceleration), 0) /
      lastValues.length;

    const firstVelocity = lastValues[0].velocity;
    const lastVelocity = lastValues[lastValues.length - 1].velocity;

    if (avgAcceleration < 0.15) return "MRU aproximado";
    if (Math.abs(lastVelocity - firstVelocity) > 0.25) return "MRUV aproximado";

    return "Movimiento real";
  };

  const pickColorFromCanvas = (event) => {
    const canvas = canvasRef.current;

    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const visibleX = event.clientX - rect.left;
    const visibleY = event.clientY - rect.top;
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = Math.round(visibleX * scaleX);
    const y = Math.round(visibleY * scaleY);

    const context = canvas.getContext("2d");
    const pixel = context.getImageData(x, y, 1, 1).data;

    const newColor = {
      r: pixel[0],
      g: pixel[1],
      b: pixel[2],
    };

    selectedColorRef.current = newColor;
    selectedPointRef.current = { x, y };

    setSelectedColor(newColor);
    setHasSelectedObject(true);
    setVideoEnded(false);

    drawSelectedPoint(context);
  };

  const clearSimulationAll = () => {
    setFormData({
      movementType: formData.movementType,
      initialPosition: "",
      finalPosition: "",
      initialVelocity: "",
      finalVelocity: "",
      acceleration: "",
      totalTime: "",
      interval: "",
      theoreticalValue: "",
    });

    setSimulationData([]);
    setCurrentPage(1);

    setResults({
      position: 0,
      velocity: 0,
      acceleration: 0,
      distance: 0,
      movement: "Sin clasificar",
      error: null,
    });
  };

  const handleInputChange = (event) => {
    const { name, value } = event.target;

    if (name === "movementType") {
      setFormData({
        movementType: value,
        initialPosition: "",
        finalPosition: "",
        initialVelocity: "",
        finalVelocity: "",
        acceleration: "",
        totalTime: "",
        interval: "",
        theoreticalValue: "",
      });

      setSimulationData([]);
      setCurrentPage(1);

      setResults({
        position: 0,
        velocity: 0,
        acceleration: 0,
        distance: 0,
        movement: "Sin clasificar",
        error: null,
      });

      return;
    }

    setFormData((prevData) => ({
      ...prevData,
      [name]: value,
    }));
  };

  const parseOptionalNumber = (value) => {
    if (value === "" || value === null || value === undefined) return null;

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const hasValue = (value) => value !== null && value !== undefined && Number.isFinite(value);

  const roundValue = (value, decimals = 4) => Number(value.toFixed(decimals));

  const classifySimulationMovement = (type) => {
    if (type === "mru") return "MRU";
    if (type === "mruv") return "MRUV";
    if (type === "freefall") return "Caída libre";

    return "Sin clasificar";
  };

  const solveMRUValues = ({ x0, xf, v0, t }) => {
    let solvedX0 = x0;
    let solvedXf = xf;
    let solvedV = v0;
    let solvedT = t;

    for (let attempt = 0; attempt < 4; attempt++) {
      if (!hasValue(solvedXf) && hasValue(solvedX0) && hasValue(solvedV) && hasValue(solvedT)) {
        solvedXf = solvedX0 + solvedV * solvedT;
      }

      if (!hasValue(solvedX0) && hasValue(solvedXf) && hasValue(solvedV) && hasValue(solvedT)) {
        solvedX0 = solvedXf - solvedV * solvedT;
      }

      if (!hasValue(solvedV) && hasValue(solvedX0) && hasValue(solvedXf) && hasValue(solvedT) && solvedT !== 0) {
        solvedV = (solvedXf - solvedX0) / solvedT;
      }

      if (!hasValue(solvedT) && hasValue(solvedX0) && hasValue(solvedXf) && hasValue(solvedV) && solvedV !== 0) {
        solvedT = (solvedXf - solvedX0) / solvedV;
      }
    }

    return {
      x0: solvedX0,
      xf: solvedXf,
      v0: solvedV,
      vf: solvedV,
      a: 0,
      t: solvedT,
    };
  };

  const solveMRUVValues = ({ x0, xf, v0, vf, a, t }) => {
    let solvedX0 = x0;
    let solvedXf = xf;
    let solvedV0 = v0;
    let solvedVf = vf;
    let solvedA = a;
    let solvedT = t;

    for (let attempt = 0; attempt < 8; attempt++) {
      const previousState = JSON.stringify({ solvedX0, solvedXf, solvedV0, solvedVf, solvedA, solvedT });

      if (!hasValue(solvedVf) && hasValue(solvedV0) && hasValue(solvedA) && hasValue(solvedT)) {
        solvedVf = solvedV0 + solvedA * solvedT;
      }

      if (!hasValue(solvedV0) && hasValue(solvedVf) && hasValue(solvedA) && hasValue(solvedT)) {
        solvedV0 = solvedVf - solvedA * solvedT;
      }

      if (!hasValue(solvedA) && hasValue(solvedV0) && hasValue(solvedVf) && hasValue(solvedT) && solvedT !== 0) {
        solvedA = (solvedVf - solvedV0) / solvedT;
      }

      if (!hasValue(solvedT) && hasValue(solvedV0) && hasValue(solvedVf) && hasValue(solvedA) && solvedA !== 0) {
        solvedT = (solvedVf - solvedV0) / solvedA;
      }

      if (!hasValue(solvedXf) && hasValue(solvedX0) && hasValue(solvedV0) && hasValue(solvedA) && hasValue(solvedT)) {
        solvedXf = solvedX0 + solvedV0 * solvedT + 0.5 * solvedA * solvedT ** 2;
      }

      if (!hasValue(solvedX0) && hasValue(solvedXf) && hasValue(solvedV0) && hasValue(solvedA) && hasValue(solvedT)) {
        solvedX0 = solvedXf - solvedV0 * solvedT - 0.5 * solvedA * solvedT ** 2;
      }

      if (!hasValue(solvedV0) && hasValue(solvedX0) && hasValue(solvedXf) && hasValue(solvedA) && hasValue(solvedT) && solvedT !== 0) {
        solvedV0 = (solvedXf - solvedX0 - 0.5 * solvedA * solvedT ** 2) / solvedT;
      }

      if (!hasValue(solvedA) && hasValue(solvedX0) && hasValue(solvedXf) && hasValue(solvedV0) && hasValue(solvedT) && solvedT !== 0) {
        solvedA = (2 * (solvedXf - solvedX0 - solvedV0 * solvedT)) / solvedT ** 2;
      }

      if (!hasValue(solvedXf) && hasValue(solvedX0) && hasValue(solvedV0) && hasValue(solvedVf) && hasValue(solvedT)) {
        solvedXf = solvedX0 + ((solvedV0 + solvedVf) / 2) * solvedT;
      }

      if (!hasValue(solvedX0) && hasValue(solvedXf) && hasValue(solvedV0) && hasValue(solvedVf) && hasValue(solvedT)) {
        solvedX0 = solvedXf - ((solvedV0 + solvedVf) / 2) * solvedT;
      }

      if (!hasValue(solvedT) && hasValue(solvedX0) && hasValue(solvedXf) && hasValue(solvedV0) && hasValue(solvedVf) && solvedV0 + solvedVf !== 0) {
        solvedT = (2 * (solvedXf - solvedX0)) / (solvedV0 + solvedVf);
      }

      if (!hasValue(solvedA) && hasValue(solvedV0) && hasValue(solvedVf) && hasValue(solvedX0) && hasValue(solvedXf) && solvedXf !== solvedX0) {
        solvedA = (solvedVf ** 2 - solvedV0 ** 2) / (2 * (solvedXf - solvedX0));
      }

      if (!hasValue(solvedVf) && hasValue(solvedV0) && hasValue(solvedA) && hasValue(solvedX0) && hasValue(solvedXf)) {
        const value = solvedV0 ** 2 + 2 * solvedA * (solvedXf - solvedX0);
        if (value >= 0) solvedVf = Math.sqrt(value);
      }

      if (!hasValue(solvedT) && hasValue(solvedX0) && hasValue(solvedXf) && hasValue(solvedV0) && hasValue(solvedA)) {
        const c = solvedX0 - solvedXf;

        if (Math.abs(solvedA) < 0.000001 && solvedV0 !== 0) {
          solvedT = (solvedXf - solvedX0) / solvedV0;
        } else if (Math.abs(solvedA) >= 0.000001) {
          const discriminant = solvedV0 ** 2 - 2 * solvedA * c;

          if (discriminant >= 0) {
            const root1 = (-solvedV0 + Math.sqrt(discriminant)) / solvedA;
            const root2 = (-solvedV0 - Math.sqrt(discriminant)) / solvedA;
            const validRoots = [root1, root2].filter((root) => root >= 0);

            if (validRoots.length > 0) {
              solvedT = Math.min(...validRoots);
            }
          }
        }
      }

      const currentState = JSON.stringify({ solvedX0, solvedXf, solvedV0, solvedVf, solvedA, solvedT });
      if (previousState === currentState) break;
    }

    return {
      x0: solvedX0,
      xf: solvedXf,
      v0: solvedV0,
      vf: solvedVf,
      a: solvedA,
      t: solvedT,
    };
  };

  const buildSimulationSeries = ({ movementType, x0, v0, a, t, interval }) => {
    const data = [];
    const safeInterval = interval && interval > 0 ? interval : Math.max(t / 20, 0.1);
    let previousPosition = x0;
    let distance = 0;

    for (let time = 0; time <= t + 0.0001; time += safeInterval) {
      const roundedTime = Number(time.toFixed(2));
      const position = movementType === "mru"
        ? x0 + v0 * roundedTime
        : x0 + v0 * roundedTime + 0.5 * a * roundedTime ** 2;
      const velocity = movementType === "mru" ? v0 : v0 + a * roundedTime;

      if (data.length > 0) {
        distance += Math.abs(position - previousPosition);
      }

      previousPosition = position;

      data.push({
        time: roundedTime,
        position: roundValue(position),
        velocity: roundValue(velocity),
        acceleration: roundValue(movementType === "mru" ? 0 : a),
        distance: roundValue(distance),
      });
    }

    const finalTime = roundValue(t, 2);
    const lastTime = data[data.length - 1]?.time;

    if (lastTime !== finalTime) {
      const position = movementType === "mru"
        ? x0 + v0 * t
        : x0 + v0 * t + 0.5 * a * t ** 2;
      const velocity = movementType === "mru" ? v0 : v0 + a * t;

      distance += Math.abs(position - previousPosition);

      data.push({
        time: finalTime,
        position: roundValue(position),
        velocity: roundValue(velocity),
        acceleration: roundValue(movementType === "mru" ? 0 : a),
        distance: roundValue(distance),
      });
    }

    return data;
  };

  const calculateSimulation = (event) => {
    event.preventDefault();

    const movementType = formData.movementType;
    const x0 = parseOptionalNumber(formData.initialPosition);
    const xf = parseOptionalNumber(formData.finalPosition);
    const v0 = parseOptionalNumber(formData.initialVelocity);
    const vf = parseOptionalNumber(formData.finalVelocity);
    const inputAcceleration = parseOptionalNumber(formData.acceleration);
    const totalTime = parseOptionalNumber(formData.totalTime);
    const interval = parseOptionalNumber(formData.interval);
    const theoreticalValue = parseOptionalNumber(formData.theoreticalValue);

    let solvedValues;

    if (movementType === "mru") {
      solvedValues = solveMRUValues({ x0, xf, v0, t: totalTime });
    } else if (movementType === "freefall") {
      const freeFallAcceleration = hasValue(inputAcceleration)
        ? inputAcceleration
        : -9.8;

      const freeFallFinalVelocity =
        hasValue(vf) || hasValue(xf) || hasValue(totalTime)
          ? vf
          : 0;

      solvedValues = solveMRUVValues({
        x0,
        xf,
        v0,
        vf: freeFallFinalVelocity,
        a: freeFallAcceleration,
        t: totalTime,
      });
    } else {
      solvedValues = solveMRUVValues({
        x0,
        xf,
        v0,
        vf,
        a: inputAcceleration,
        t: totalTime,
      });
    }

    const missingRequiredValues = [];

    if (!hasValue(solvedValues.x0)) missingRequiredValues.push("posición inicial");
    if (!hasValue(solvedValues.v0)) missingRequiredValues.push("velocidad inicial");
    if (!hasValue(solvedValues.t)) missingRequiredValues.push("tiempo total");
    if (movementType !== "mru" && !hasValue(solvedValues.a)) missingRequiredValues.push("aceleración");

    if (missingRequiredValues.length > 0) {
      alert(
        `Faltan datos para calcular el movimiento. Ingresa más información para obtener: ${missingRequiredValues.join(", ")}.`
      );
      return;
    }

    if (solvedValues.t <= 0) {
      alert("El tiempo total debe ser mayor a 0.");
      return;
    }

    if (interval !== null && interval <= 0) {
      alert("El intervalo debe ser mayor a 0.");
      return;
    }

    const data = buildSimulationSeries({
      movementType,
      x0: solvedValues.x0,
      v0: solvedValues.v0,
      a: movementType === "mru" ? 0 : solvedValues.a,
      t: solvedValues.t,
      interval,
    });

    const lastItem = data[data.length - 1];
    const movement = classifySimulationMovement(movementType);

    let error = null;

    if (hasValue(theoreticalValue) && theoreticalValue !== 0) {
      error = Math.abs((lastItem.position - theoreticalValue) / theoreticalValue) * 100;
    }

    setFormData((prevData) => ({
      ...prevData,
      initialPosition: hasValue(solvedValues.x0) ? String(roundValue(solvedValues.x0)) : prevData.initialPosition,
      finalPosition: hasValue(solvedValues.xf) ? String(roundValue(solvedValues.xf)) : prevData.finalPosition,
      initialVelocity: hasValue(solvedValues.v0) ? String(roundValue(solvedValues.v0)) : prevData.initialVelocity,
      finalVelocity: hasValue(solvedValues.vf) ? String(roundValue(solvedValues.vf)) : prevData.finalVelocity,
      acceleration: movementType === "mru"
        ? "0"
        : hasValue(solvedValues.a)
          ? String(roundValue(solvedValues.a))
          : prevData.acceleration,
      totalTime: hasValue(solvedValues.t) ? String(roundValue(solvedValues.t)) : prevData.totalTime,
      interval: interval && interval > 0 ? String(interval) : String(Math.max(solvedValues.t / 20, 0.1).toFixed(2)),
    }));

    setSimulationData(data);
    setCurrentPage(1);
    setResults({
      position: lastItem.position,
      velocity: lastItem.velocity,
      acceleration: lastItem.acceleration,
      distance: lastItem.distance,
      movement,
      error: error === null ? null : Number(error.toFixed(2)),
    });
  };

  const clearSimulation = () => {
    setSimulationData([]);
    setResults(emptyResults);
    setCurrentPage(1);
  };

  const createChartSvg = (title, data, unit) => {
    const width = 520;
    const height = 260;
    const padding = 45;

    if (!data || data.length === 0) {
      return `<p>No hay datos para la gráfica: ${title}</p>`;
    }

    const xValues = data.map((point) => point.x);
    const yValues = data.map((point) => point.y);
    const minX = Math.min(...xValues);
    const maxX = Math.max(...xValues);
    const minY = Math.min(...yValues);
    const maxY = Math.max(...yValues);
    const xRange = maxX - minX || 1;
    const yRange = maxY - minY || 1;

    const points = data
      .map((point) => {
        const x = padding + ((point.x - minX) / xRange) * (width - padding * 2);
        const y = height - padding - ((point.y - minY) / yRange) * (height - padding * 2);
        return `${x},${y}`;
      })
      .join(" ");

    return `
      <div class="pdf-chart">
        <h3>${title}</h3>
        <svg viewBox="0 0 ${width} ${height}" width="100%" height="260">
          <line x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}" stroke="#334155" stroke-width="2" />
          <line x1="${padding}" y1="${padding}" x2="${padding}" y2="${height - padding}" stroke="#334155" stroke-width="2" />
          <polyline points="${points}" fill="none" stroke="#0284c7" stroke-width="3" />
          <text x="${padding}" y="${height - 12}" font-size="12">t: ${minX}s</text>
          <text x="${width - 105}" y="${height - 12}" font-size="12">t: ${maxX}s</text>
          <text x="8" y="${padding}" font-size="12">${maxY.toFixed(2)} ${unit}</text>
          <text x="8" y="${height - padding}" font-size="12">${minY.toFixed(2)} ${unit}</text>
        </svg>
      </div>
    `;
  };

  const generatePDFReport = () => {
    if (activeData.length === 0) {
      alert("Primero debes generar datos para crear el PDF.");
      return;
    }

    const modeName =
      mode === "video"
        ? "Cargar video"
        : mode === "camera"
          ? "Usar cámara"
          : "Simulación manual";

    const rows = activeData
      .map(
        (item) => `
          <tr>
            <td>${item.time}</td>
            <td>${item.position}</td>
            <td>${item.velocity}</td>
            <td>${item.acceleration}</td>
            <td>${item.distance}</td>
          </tr>
        `
      )
      .join("");

    const reportWindow = window.open("", "_blank");

    if (!reportWindow) {
      alert("El navegador bloqueó la ventana del reporte. Permite ventanas emergentes.");
      return;
    }

    reportWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Reporte de movimiento</title>
          <style>
            body {
              font-family: Arial, Helvetica, sans-serif;
              color: #0f172a;
              margin: 32px;
            }

            h1, h2, h3 {
              margin-bottom: 8px;
            }

            .summary {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 12px;
              margin: 20px 0;
            }

            .item {
              border: 1px solid #cbd5e1;
              border-radius: 10px;
              padding: 12px;
            }

            .item span {
              display: block;
              color: #64748b;
              font-size: 13px;
              margin-bottom: 4px;
            }

            .item strong {
              font-size: 18px;
            }

            .pdf-chart {
              page-break-inside: avoid;
              border: 1px solid #cbd5e1;
              border-radius: 10px;
              padding: 12px;
              margin-bottom: 16px;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 16px;
              font-size: 12px;
            }

            th, td {
              border: 1px solid #cbd5e1;
              padding: 8px;
              text-align: left;
            }

            th {
              background: #e2e8f0;
            }

            @media print {
              body {
                margin: 18mm;
              }
            }
          </style>
        </head>
        <body>
          <h1>Sistema de Monitoreo de Movimiento</h1>
          <p><strong>Modo:</strong> ${modeName}</p>
          <p><strong>Fecha:</strong> ${new Date().toLocaleString()}</p>

          <h2>Resultados</h2>
          <section class="summary">
            <div class="item"><span>Posición</span><strong>${results.position.toFixed(2)} m</strong></div>
            <div class="item"><span>Velocidad</span><strong>${results.velocity.toFixed(2)} m/s</strong></div>
            <div class="item"><span>Aceleración</span><strong>${results.acceleration.toFixed(2)} m/s²</strong></div>
            <div class="item"><span>Distancia recorrida</span><strong>${results.distance.toFixed(2)} m</strong></div>
            <div class="item"><span>Movimiento</span><strong>${results.movement}</strong></div>
            <div class="item"><span>Margen de error</span><strong>${results.error === null ? "No calculado" : `${results.error}%`}</strong></div>
          </section>

          <h2>Gráficas</h2>
          ${createChartSvg("Posición vs tiempo", chartData.position, "m")}
          ${createChartSvg("Velocidad vs tiempo", chartData.velocity, "m/s")}
          ${createChartSvg("Aceleración vs tiempo", chartData.acceleration, "m/s²")}

          <h2>Tabla de datos</h2>
          <table>
            <thead>
              <tr>
                <th>Tiempo (s)</th>
                <th>Posición (m)</th>
                <th>Velocidad (m/s)</th>
                <th>Aceleración (m/s²)</th>
                <th>Distancia (m)</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>

          <script>
            window.onload = function () {
              window.focus();
              window.print();
            };
          </script>
        </body>
      </html>
    `);

    reportWindow.document.close();
  };

  return (
    <main className={`app ${theme === "dark" ? "dark-theme" : "light-theme"}`}>
      <section className="header">
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setTheme((prevTheme) => (prevTheme === "light" ? "dark" : "light"))}
          title={theme === "light" ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
          aria-label={theme === "light" ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
        >
          {theme === "light" ? "🌙" : "☀️"}
        </button>

        <div>
          <h1>Sistema de Monitoreo de Movimiento</h1>
          <p>
            Analiza posición, velocidad y aceleración usando video, cámara o datos
            simulados.
          </p>
        </div>
      </section>

      <section className="mode-panel">
        <button
          type="button"
          className={`mode-card ${mode === "video" ? "active" : ""}`}
          onClick={() => handleModeChange("video")}
        >
          <span>01</span>
          <strong>Cargar video</strong>
          <small>Subir un video para seleccionar y rastrear un objeto.</small>
        </button>

        <button
          type="button"
          className={`mode-card ${mode === "camera" ? "active" : ""}`}
          onClick={() => handleModeChange("camera")}
        >
          <span>02</span>
          <strong>Usar cámara</strong>
          <small>Activar la cámara para rastrear un objeto en tiempo real.</small>
        </button>

        <button
          type="button"
          className={`mode-card ${mode === "simulation" ? "active" : ""}`}
          onClick={() => handleModeChange("simulation")}
        >
          <span>03</span>
          <strong>Simulación manual</strong>
          <small>Ingresar datos para calcular el movimiento.</small>
        </button>
      </section>

      <section className="dashboard">
        <div className="analysis-panel">
          <div className="panel-title">
            <h2>Área de análisis</h2>
            <p>
              {mode === "video"
                ? "Carga un video, selecciona el objeto y comienza el rastreo."
                : mode === "camera"
                  ? "Activa la cámara, selecciona el objeto y comienza el rastreo."
                  : "Ingresa datos físicos para calcular y graficar el movimiento."}
            </p>
          </div>

          {mode === "video" ? (
            <div className="video-section">
              <div className="video-actions">
                <label className="file-button">
                  Cargar video
                  <input type="file" accept="video/*" onChange={handleVideoUpload} />
                </label>

                <button
                  type="button"
                  onClick={startTracking}
                  disabled={!videoUrl || !hasSelectedObject || videoEnded}
                  title={
                    videoEnded
                      ? "El video finalizó. Reinicia o carga otro video."
                      : "Primero selecciona el objeto en el video"
                  }
                >
                  Iniciar rastreo
                </button>

                <button
                  type="button"
                  onClick={playLoadedVideo}
                  disabled={!trackingActive}
                >
                  Reproducir video
                </button>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={pauseLoadedVideo}
                  disabled={!trackingActive}
                >
                  Pausar video
                </button>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={stopTracking}
                  disabled={!trackingActive}
                >
                  Pausar rastreo
                </button>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={restartLoadedVideo}
                  disabled={!videoUrl}
                >
                  Reiniciar video
                </button>

                <button type="button" className="secondary-button" onClick={clearVideoFlow}>
                  Limpiar datos
                </button>
              </div>

              {videoUrl && (
                <div className="camera-config">
                  <label>
                    Color seleccionado
                    <span
                      className="color-preview"
                      style={{
                        backgroundColor: `rgb(${selectedColor.r}, ${selectedColor.g}, ${selectedColor.b})`,
                      }}
                    />
                  </label>

                  <label>
                    Sensibilidad
                    <input
                      type="range"
                      min="20"
                      max="160"
                      value={threshold}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        thresholdRef.current = value;
                        setThreshold(value);
                      }}
                    />
                    <small>{threshold}</small>
                  </label>

                  <label>
                    Pixeles por metro
                    <input
                      type="number"
                      min="1"
                      value={pixelsPerMeter}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        pixelsPerMeterRef.current = value;
                        setPixelsPerMeter(value);
                      }}
                    />
                  </label>
                </div>
              )}

              <div className="preview-box video-preview">
                {videoUrl ? (
                  <>
                    <video
                      ref={videoRef}
                      src={videoUrl}
                      className="hidden-video"
                      preload="auto"
                      muted
                      playsInline
                      onLoadedMetadata={showLoadedVideoFirstFrame}
                      onLoadedData={showLoadedVideoFirstFrame}
                      onCanPlay={showLoadedVideoFirstFrame}
                      onSeeked={() => {
                        drawCameraFrame();
                      }}
                    />

                    <canvas
                      ref={canvasRef}
                      className="camera-canvas"
                      onClick={pickColorFromCanvas}
                      title="Haz clic sobre el objeto para seleccionar su color"
                    />
                  </>
                ) : (
                  <div className="empty-state">
                    <strong>Sin video cargado</strong>
                    <p>Carga un video para seleccionar el objeto a rastrear.</p>
                  </div>
                )}
              </div>

              <div className="info-box">
                Orden recomendado: cargar video, seleccionar objeto, iniciar rastreo y reproducir video.
              </div>
            </div>
          ) : mode === "camera" ? (
            <div className="video-section">
              <div className="video-actions">
                <button type="button" onClick={startCamera}>
                  Usar cámara
                </button>

                <button
                  type="button"
                  onClick={startTracking}
                  disabled={!hasSelectedObject}
                >
                  Iniciar rastreo
                </button>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={stopTracking}
                  disabled={!trackingActive}
                >
                  Pausar rastreo
                </button>

                <button type="button" className="secondary-button" onClick={stopCamera}>
                  Detener cámara
                </button>

                <button type="button" className="secondary-button" onClick={clearCameraFlow}>
                  Limpiar datos
                </button>
              </div>

              {cameraActive && (
                <div className="camera-config">
                  <label>
                    Color seleccionado
                    <span
                      className="color-preview"
                      style={{
                        backgroundColor: `rgb(${selectedColor.r}, ${selectedColor.g}, ${selectedColor.b})`,
                      }}
                    />
                  </label>

                  <label>
                    Sensibilidad
                    <input
                      type="range"
                      min="20"
                      max="160"
                      value={threshold}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        thresholdRef.current = value;
                        setThreshold(value);
                      }}
                    />
                    <small>{threshold}</small>
                  </label>

                  <label>
                    Pixeles por metro
                    <input
                      type="number"
                      min="1"
                      value={pixelsPerMeter}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        pixelsPerMeterRef.current = value;
                        setPixelsPerMeter(value);
                      }}
                    />
                  </label>
                </div>
              )}

              <div className="preview-box video-preview">
                {cameraActive ? (
                  <>
                    <video
                      ref={cameraVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="hidden-video"
                    />

                    <canvas
                      ref={canvasRef}
                      className="camera-canvas"
                      onClick={pickColorFromCanvas}
                      title="Haz clic sobre el objeto para seleccionar su color"
                    />
                  </>
                ) : (
                  <div className="empty-state">
                    <strong>Cámara detenida</strong>
                    <p>Presiona “Usar cámara” para iniciar la captura.</p>
                  </div>
                )}
              </div>

              <div className="info-box">
                Activa la cámara, haz clic sobre el objeto para seleccionar su color y luego inicia el rastreo.
              </div>
            </div>
          ) : (
            <form className="simulation-form" onSubmit={calculateSimulation}>
              <div className="form-grid">
                <label>
                  Tipo de movimiento
                  <select
                    name="movementType"
                    value={formData.movementType}
                    onChange={handleInputChange}
                  >
                    <option value="mru">MRU</option>
                    <option value="mruv">MRUV</option>
                    <option value="freefall">Caída libre</option>
                  </select>
                </label>

                <label>
                  Posición inicial x₀ / y₀ (m)
                  <input
                    type="number"
                    step="any"
                    name="initialPosition"
                    value={formData.initialPosition}
                    onChange={handleInputChange}
                    placeholder="Ejemplo: 0"
                  />
                </label>

                <label>
                  Posición final x / y (m)
                  <input
                    type="number"
                    step="any"
                    name="finalPosition"
                    value={formData.finalPosition}
                    onChange={handleInputChange}
                    placeholder="Déjalo vacío si deseas calcularlo"
                  />
                </label>

                <label>
                  Velocidad inicial v₀ (m/s)
                  <input
                    type="number"
                    step="any"
                    name="initialVelocity"
                    value={formData.initialVelocity}
                    onChange={handleInputChange}
                    placeholder="Ejemplo: 30"
                  />
                </label>

                <label>
                  Velocidad final v (m/s)
                  <input
                    type="number"
                    step="any"
                    name="finalVelocity"
                    value={formData.finalVelocity}
                    onChange={handleInputChange}
                    placeholder="Déjalo vacío si deseas calcularlo"
                  />
                </label>

                <label>
                  Aceleración a (m/s²)
                  <input
                    type="number"
                    step="any"
                    name="acceleration"
                    value={formData.acceleration}
                    onChange={handleInputChange}
                    placeholder={formData.movementType === "freefall" ? "Si lo dejas vacío usa -9.8" : "Ejemplo: 2"}
                  />
                </label>

                <label>
                  Tiempo total (s)
                  <input
                    type="number"
                    step="any"
                    min="0.1"
                    name="totalTime"
                    value={formData.totalTime}
                    onChange={handleInputChange}
                    placeholder="Déjalo vacío si deseas calcularlo"
                  />
                </label>

                <label>
                  Intervalo Δt (s)
                  <input
                    type="number"
                    step="any"
                    min="0.1"
                    name="interval"
                    value={formData.interval}
                    onChange={handleInputChange}
                    placeholder="Ejemplo: 1"
                  />
                </label>

                <label>
                  Valor teórico final opcional (m)
                  <input
                    type="number"
                    step="any"
                    name="theoreticalValue"
                    value={formData.theoreticalValue}
                    onChange={handleInputChange}
                    placeholder="Para margen de error"
                  />
                </label>
              </div>

              <p className="simulation-help">
                Puedes dejar vacíos los valores que quieras calcular. En MRU se usa aceleración 0; en caída libre, si dejas aceleración vacía, se usa -9.8 m/s².
              </p>

              <div className="form-actions">
                <button type="submit">Calcular movimiento</button>
                <button type="button" className="secondary-button" onClick={clearSimulation}>
                  Limpiar
                </button>
              </div>
            </form>
          )}
        </div>

        <aside className="results-panel">
          <h2>Resultados</h2>

          <div className="result-item">
            <span>Posición</span>
            <strong>{results.position.toFixed(2)} m</strong>
          </div>

          <div className="result-item">
            <span>Velocidad</span>
            <strong>{results.velocity.toFixed(2)} m/s</strong>
          </div>

          <div className="result-item">
            <span>Aceleración</span>
            <strong>{results.acceleration.toFixed(2)} m/s²</strong>
          </div>

          <div className="result-item">
            <span>Distancia recorrida</span>
            <strong>{results.distance.toFixed(2)} m</strong>
          </div>

          <div className="result-item">
            <span>Movimiento</span>
            <strong>{results.movement}</strong>
          </div>

          <div className="result-item">
            <span>Margen de error</span>
            <strong>
              {results.error === null ? "No calculado" : `${results.error}%`}
            </strong>
          </div>

          <button type="button" className="report-button" onClick={generatePDFReport}>
            Generar PDF
          </button>
        </aside>
      </section>

      <section className="charts-section">
        <div className="section-header">
          <div>
            <h2>Gráficas del movimiento</h2>
            <p>Posición, velocidad y aceleración respecto al tiempo.</p>
          </div>
        </div>

        <div className="charts-grid">
          <SimpleChart title="Posición vs tiempo" data={chartData.position} unit="m" />
          <SimpleChart title="Velocidad vs tiempo" data={chartData.velocity} unit="m/s" />
          <SimpleChart title="Aceleración vs tiempo" data={chartData.acceleration} unit="m/s²" />
        </div>
      </section>

      <section className="table-section">
        <div className="section-header">
          <div>
            <h2>Tabla de datos</h2>
            <p>Datos generados por video, cámara o simulación.</p>
          </div>
        </div>

        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Tiempo (s)</th>
                <th>Posición (m)</th>
                <th>Velocidad (m/s)</th>
                <th>Aceleración (m/s²)</th>
                <th>Distancia (m)</th>
              </tr>
            </thead>

            <tbody>
              {activeData.length === 0 ? (
                <tr>
                  <td colSpan="5">No hay datos generados todavía.</td>
                </tr>
              ) : (
                paginatedData.map((item, index) => (
                  <tr key={`${item.time}-${index}`}>
                    <td>{item.time}</td>
                    <td>{item.position}</td>
                    <td>{item.velocity}</td>
                    <td>{item.acceleration}</td>
                    <td>{item.distance}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {activeData.length > recordsPerPage && (
          <div className="pagination">
            <button
              type="button"
              className="secondary-button"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((prevPage) => prevPage - 1)}
            >
              Anterior
            </button>

            <span>
              Página {currentPage} de {totalPages}
            </span>

            <button
              type="button"
              className="secondary-button"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((prevPage) => prevPage + 1)}
            >
              Siguiente
            </button>
          </div>
        )}
      </section>
    </main>
  );
}

function SimpleChart({ title, data, unit }) {
  const width = 420;
  const height = 220;
  const padding = 35;

  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <strong>{title}</strong>
        <p>Genera datos para ver la gráfica.</p>
      </div>
    );
  }

  const xValues = data.map((point) => point.x);
  const yValues = data.map((point) => point.y);

  const minX = Math.min(...xValues);
  const maxX = Math.max(...xValues);
  const minY = Math.min(...yValues);
  const maxY = Math.max(...yValues);

  const xRange = maxX - minX || 1;
  const yRange = maxY - minY || 1;

  const points = data
    .map((point) => {
      const x = padding + ((point.x - minX) / xRange) * (width - padding * 2);
      const y =
        height -
        padding -
        ((point.y - minY) / yRange) * (height - padding * 2);

      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="chart-card chart-card-svg">
      <strong>{title}</strong>

      <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg">
        <line
          x1={padding}
          y1={height - padding}
          x2={width - padding}
          y2={height - padding}
          className="axis"
        />

        <line
          x1={padding}
          y1={padding}
          x2={padding}
          y2={height - padding}
          className="axis"
        />

        <polyline points={points} className="chart-line" />

        {data.map((point, index) => {
          const x = padding + ((point.x - minX) / xRange) * (width - padding * 2);
          const y =
            height -
            padding -
            ((point.y - minY) / yRange) * (height - padding * 2);

          return <circle key={index} cx={x} cy={y} r="3" className="chart-dot" />;
        })}

        <text x={padding} y={height - 8} className="chart-label">
          t: {minX}s
        </text>

        <text x={width - 90} y={height - 8} className="chart-label">
          t: {maxX}s
        </text>

        <text x={8} y={padding} className="chart-label">
          {maxY.toFixed(1)} {unit}
        </text>

        <text x={8} y={height - padding} className="chart-label">
          {minY.toFixed(1)} {unit}
        </text>
      </svg>
    </div>
  );
}

export default App;