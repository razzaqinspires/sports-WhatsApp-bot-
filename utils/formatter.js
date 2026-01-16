// File: utils/formatter.js

/**
 * Converts a BigInt nanosecond value into a dynamic string format (µs or ms).
 * @param {bigint} ns - The duration in nanoseconds.
 * @returns {string} - The formatted time string.
 */
export function formatTime(ns) {
  const durationNs = Number(ns);

  if (durationNs < 1_000_000) { // Under 1 ms, use µs
    return `${(durationNs / 1_000).toFixed(2)} µs`;
  } else { // 1 ms or more, use ms
    return `${(durationNs / 1_000_000).toFixed(2)} ms`;
  }
}

/**
 * Converts a timestamp into a human-readable "time ago" format.
 * @param {number} timestamp - The timestamp in milliseconds (e.g., Date.now()).
 * @returns {string} - The formatted "time ago" string.
 */
export function formatTimeAgo(timestamp) {
  if (!timestamp) return 'Never';

  const now = Date.now();
  const seconds = Math.floor((now - timestamp) / 1000);

  let interval = seconds / 31536000;
  if (interval > 1) return Math.floor(interval) + " years ago";
  interval = seconds / 2592000;
  if (interval > 1) return Math.floor(interval) + " months ago";
  interval = seconds / 86400;
  if (interval > 1) return Math.floor(interval) + " days ago";
  interval = seconds / 3600;
  if (interval > 1) return Math.floor(interval) + " hours ago";
  interval = seconds / 60;
  if (interval > 1) return Math.floor(interval) + " minutes ago";
  return "Just now";
}

/**
 * Converts a duration in milliseconds to HH:MM:SS format.
 * @param {number} ms - The duration in milliseconds.
 * @returns {string} - The formatted duration string.
 */
export function formatDuration(ms) {
  if (!ms || ms < 0) ms = 0;
  const seconds = Math.floor((ms / 1000) % 60);
  const minutes = Math.floor((ms / (1000 * 60)) % 60);
  const hours = Math.floor(ms / (1000 * 60 * 60));
  return [hours, minutes, seconds].map(v => v.toString().padStart(2, '0')).join(':');
}