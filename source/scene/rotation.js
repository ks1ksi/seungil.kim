import { clamp, mix, tau } from './math.js';

// Spin is in turns, roll and pitch in radians. Velocity always uses seconds.
export function createRotation() {
  return {
    spin: 0,
    roll: 0,
    pitch: 0,
    velocity: 0,
    rollVelocity: 0,

    stop() {
      this.velocity = this.rollVelocity = 0;
    },
    reset() {
      this.stop();
      this.spin = this.roll = this.pitch = 0;
    },
    get turning() {
      return Math.abs(this.velocity) > 0.01 || Math.abs(this.rollVelocity) > 0.01 * tau;
    },
    move(dx, dy, seconds, radius, incline, live) {
      const u = dx / Math.max(1, radius),
        v = dy / Math.max(1, radius);
      const amount = -u * 0.226;
      const deflect = live ? -0.136 * u - 0.24 * v : -0.26 * u - 0.62 * v;
      this.pitch = clamp(this.pitch + v * 0.5, 0.07 - incline, 0.89 - incline);
      this.spin += amount;
      this.roll += deflect;
      // Smooth over 25 ms regardless of the device's event rate.
      const blend = 1 - Math.exp(-40 * seconds);
      this.velocity = clamp(mix(this.velocity, amount / seconds, blend), -0.68, 0.68);
      this.rollVelocity = clamp(mix(this.rollVelocity, deflect / seconds, blend), -1.6, 1.6);
    },
    coast(dt, hover) {
      // Integrate decay over this frame so the same flick covers the same
      // distance at 30, 60 and 120 Hz, including the slower tail at rest.
      const spinDecay = Math.exp(-dt * 2.84),
        rollDecay = Math.exp(-dt * 3.52);
      this.spin += dt * (0.0045 + 0.008 * hover) + (this.velocity * (1 - spinDecay)) / 2.84;
      this.roll += (this.rollVelocity * (1 - rollDecay)) / 3.52;
      this.velocity *= spinDecay;
      this.rollVelocity *= rollDecay;
    },
  };
}
