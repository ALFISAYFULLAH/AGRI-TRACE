import { useCallback, useEffect, useRef, useState } from 'react';

export interface SensorState {
  supported: boolean;
  permissionNeeded: boolean;
  permissionGranted: boolean;
  headingDeg: number | null; // 0-360 compass heading
  isMoving: boolean; // detected by accelerometer variance
  accelMagnitude: number; // m/s^2 dynamic acceleration
  stepCount: number;
}

export function useFieldSensors() {
  const [sensor, setSensor] = useState<SensorState>({
    supported: typeof window !== 'undefined' && ('DeviceOrientationEvent' in window || 'DeviceMotionEvent' in window),
    permissionNeeded:
      typeof DeviceMotionEvent !== 'undefined' &&
      typeof (DeviceMotionEvent as any).requestPermission === 'function',
    permissionGranted:
      typeof DeviceMotionEvent === 'undefined' ||
      typeof (DeviceMotionEvent as any).requestPermission !== 'function',
    headingDeg: null,
    isMoving: false,
    accelMagnitude: 0,
    stepCount: 0,
  });

  const accelHistoryRef = useRef<number[]>([]);
  const lastStepTimeRef = useRef<number>(0);

  const handleOrientation = useCallback((event: DeviceOrientationEvent) => {
    // webkitCompassHeading for iOS, alpha fallback for Android
    const webkitHeading = (event as any).webkitCompassHeading;
    let heading: number | null = null;
    if (typeof webkitHeading === 'number' && !Number.isNaN(webkitHeading)) {
      heading = Math.round(webkitHeading);
    } else if (typeof event.alpha === 'number' && !Number.isNaN(event.alpha)) {
      heading = Math.round((360 - event.alpha) % 360);
    }

    if (heading !== null) {
      setSensor((prev) => ({ ...prev, headingDeg: heading }));
    }
  }, []);

  const handleMotion = useCallback((event: DeviceMotionEvent) => {
    const acc = event.acceleration ?? event.accelerationIncludingGravity;
    if (!acc) return;

    const x = acc.x ?? 0;
    const y = acc.y ?? 0;
    const z = acc.z ?? 0;
    const rawMag = Math.sqrt(x * x + y * y + z * z);

    // If using accelerationIncludingGravity, subtract ~9.81
    const dynamicMag = event.acceleration
      ? rawMag
      : Math.abs(rawMag - 9.81);

    const hist = accelHistoryRef.current;
    hist.push(dynamicMag);
    if (hist.length > 15) hist.shift();

    const avgMag = hist.reduce((s, v) => s + v, 0) / hist.length;
    const moving = avgMag > 0.45;

    const now = Date.now();
    let stepInc = 0;
    if (dynamicMag > 1.35 && now - lastStepTimeRef.current > 380) {
      lastStepTimeRef.current = now;
      stepInc = 1;
    }

    setSensor((prev) => ({
      ...prev,
      isMoving: moving,
      accelMagnitude: Number(avgMag.toFixed(2)),
      stepCount: prev.stepCount + stepInc,
    }));
  }, []);

  const requestSensorPermission = useCallback(async () => {
    try {
      if (
        typeof DeviceMotionEvent !== 'undefined' &&
        typeof (DeviceMotionEvent as any).requestPermission === 'function'
      ) {
        const res = await (DeviceMotionEvent as any).requestPermission();
        if (res !== 'granted') return false;
      }
      if (
        typeof DeviceOrientationEvent !== 'undefined' &&
        typeof (DeviceOrientationEvent as any).requestPermission === 'function'
      ) {
        await (DeviceOrientationEvent as any).requestPermission();
      }
      setSensor((prev) => ({ ...prev, permissionGranted: true, permissionNeeded: false }));
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (!sensor.permissionGranted) return;

    window.addEventListener('deviceorientation', handleOrientation, true);
    window.addEventListener('devicemotion', handleMotion, true);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation, true);
      window.removeEventListener('devicemotion', handleMotion, true);
    };
  }, [sensor.permissionGranted, handleOrientation, handleMotion]);

  const resetSteps = useCallback(() => {
    setSensor((prev) => ({ ...prev, stepCount: 0 }));
  }, []);

  return {
    sensor,
    requestSensorPermission,
    resetSteps,
  };
}
