"""Recover the parameters of the parametric curve from xy_data.csv.

For a candidate rotation (theta) and horizontal translation (X), rotate every
observed point into the curve's local coordinates.  In that coordinate system
the first coordinate is t and the second must equal exp(M*t)*sin(0.3*t).
The script uses a coarse-to-fine grid search over the bounded parameter space.
"""

from pathlib import Path
import csv
import math
import numpy as np

DATA_PATH = Path(__file__).with_name("xy_data.csv")


def read_points(path: Path) -> tuple[np.ndarray, np.ndarray]:
    with path.open(newline="") as handle:
        rows = list(csv.DictReader(handle))
    return (np.array([float(row["x"]) for row in rows]),
            np.array([float(row["y"]) for row in rows]))


def loss(x: np.ndarray, y: np.ndarray, theta: float, m: float, shift: float) -> float:
    """Mean squared local-coordinate residual for one candidate."""
    cosine, sine = math.cos(theta), math.sin(theta)
    u = (x - shift) * cosine + (y - 42.0) * sine
    v = -(x - shift) * sine + (y - 42.0) * cosine
    model = np.exp(m * u) * np.sin(0.3 * u)
    # Penalize candidates that map observations outside the stated t range.
    range_penalty = np.square(np.maximum(6.0 - u, 0.0)) + np.square(np.maximum(u - 60.0, 0.0))
    return float(np.mean(np.square(v - model) + 20.0 * range_penalty))


def search(x: np.ndarray, y: np.ndarray) -> tuple[float, float, float, float]:
    # Each pass centers a smaller, denser grid on the best prior result.
    theta_bounds = (math.radians(0.01), math.radians(49.99))
    m_bounds = (-0.0499, 0.0499)
    x_bounds = (0.01, 99.99)
    best = None
    for count in (41, 31, 31, 31):
        theta_values = np.linspace(*theta_bounds, count)
        m_values = np.linspace(*m_bounds, count)
        x_values = np.linspace(*x_bounds, count)
        for theta in theta_values:
            for m in m_values:
                for shift in x_values:
                    value = loss(x, y, float(theta), float(m), float(shift))
                    if best is None or value < best[0]:
                        best = (value, float(theta), float(m), float(shift))
        _, theta, m, shift = best
        theta_step = (theta_bounds[1] - theta_bounds[0]) / (count - 1)
        m_step = (m_bounds[1] - m_bounds[0]) / (count - 1)
        x_step = (x_bounds[1] - x_bounds[0]) / (count - 1)
        theta_bounds = (max(math.radians(0.0001), theta - theta_step),
                        min(math.radians(49.9999), theta + theta_step))
        m_bounds = (max(-0.05, m - m_step), min(0.05, m + m_step))
        x_bounds = (max(0.0, shift - x_step), min(100.0, shift + x_step))
    return best


if __name__ == "__main__":
    xs, ys = read_points(DATA_PATH)
    mse, theta, m, shift = search(xs, ys)
    print(f"theta = {theta:.10f} rad ({math.degrees(theta):.8f} deg)")
    print(f"M = {m:.10f}")
    print(f"X = {shift:.10f}")
    print(f"mean squared local residual = {mse:.12g}")
