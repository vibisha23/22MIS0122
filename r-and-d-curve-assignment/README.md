# Parametric Curve Parameter Recovery

## Answer

The recovered unknown parameters are:

\[
\theta = 0.5235987756\ \text{radians} = 30^\circ,
\qquad M = 0.0300000000,
\qquad X = 55.0000000000.
\]

The fitted curve is:

\[
\begin{aligned}
x(t) &= t\cos(0.5235987756)
       - e^{0.03|t|}\sin(0.3t)\sin(0.5235987756) + 55,\\
y(t) &= 42 + t\sin(0.5235987756)
       + e^{0.03|t|}\sin(0.3t)\cos(0.5235987756),
\qquad 6 < t < 60.
\end{aligned}
\]

## Method

The data points are not assumed to be ordered by their underlying parameter
`t`.  For each candidate `(theta, M, X)`, the point coordinates are rotated
back into the curve's local coordinate system:

\[
u=(x-X)\cos\theta+(y-42)\sin\theta,
\qquad
v=-(x-X)\sin\theta+(y-42)\cos\theta.
\]

For the correct parameters, `u` is `t` and the remaining coordinate must
satisfy:

\[
v=e^{M u}\sin(0.3u).
\]

`fit_curve.py` performs a bounded coarse-to-fine grid search over the ranges
specified in the assignment and minimizes the mean squared residual of this
equation.  It also penalizes candidates that map points outside the allowed
range `6 < t < 60`.

The fitted values before rounding were theta = 0.5235961770 radians,
M = 0.0299998800, and X = 54.9997405926.  Their negligible residual and their
proximity to the exact simple values above support the final rounded answer.

## Reproduce

Run the following command from this directory using Python with NumPy:

```text
python fit_curve.py
```

The script reads the included `xy_data.csv` and prints the recovered values.
