"""Finite JSON RPC: reset -> ok; initialize -> ok; optimize -> ok; result -> circles.
The initialized decimal incumbent is preserved unless refinement improves its
exact radius sum. Refinement false leaves state untouched.
"""
from decimal import Decimal, localcontext
from math import isqrt
import time
import numpy as np
from scipy.optimize import linprog

_state = None
_seed = 0
_SCALE = 10**15


def exact_score(circles):
    with localcontext() as ctx:
        # Inputs have at most 64 characters; this also covers products exactly.
        ctx.prec = 300
        decimal_circles = [[Decimal(v) for v in row] for row in circles]
        assert len(decimal_circles) == 26
        for x, y, r in decimal_circles:
            assert x.is_finite() and y.is_finite() and r.is_finite()
            assert r >= 0
            assert x - r >= 0 and x + r <= 1
            assert y - r >= 0 and y + r <= 1
        for i, (xi, yi, ri) in enumerate(decimal_circles):
            for xj, yj, rj in decimal_circles[:i]:
                assert (xi - xj) ** 2 + (yi - yj) ** 2 >= (ri + rj) ** 2
        return sum((row[2] for row in decimal_circles), Decimal(0))


def emitted(z):
    """Quantize, repair with integer arithmetic, then validate actual strings."""
    if not np.all(np.isfinite(z)):
        return None
    points = [[min(_SCALE, max(0, int(round(float(x) * _SCALE)))),
               min(_SCALE, max(0, int(round(float(y) * _SCALE)))),
               max(0, int(np.floor(float(r) * _SCALE)) - 4)] for x, y, r in z]
    for p in points:
        p[2] = min(p[2], p[0], p[1], _SCALE-p[0], _SCALE-p[1])
    for i, p in enumerate(points):
        for q in points[:i]:
            clearance = isqrt((p[0]-q[0])**2 + (p[1]-q[1])**2)
            excess = p[2] + q[2] - clearance
            if excess > 0:
                reduction = min(p[2], max((excess + 1)//2, excess - q[2]))
                p[2] -= reduction
                q[2] -= min(q[2], excess - reduction)
    circles = [[str(v // _SCALE) + '.' + str(v % _SCALE).zfill(15)
                for v in row] for row in points]
    exact_score(circles)
    return circles


def conservative_start(centers):
    centers = np.clip(centers, 1e-8, 1-1e-8)
    delta = centers[:, None, :] - centers[None, :, :]
    distance = np.linalg.norm(delta, axis=2)
    np.fill_diagonal(distance, np.inf)
    if np.min(distance) < 1e-10:
        return None
    radii = np.minimum(np.min(distance, axis=1)*0.49,
                       np.min(np.minimum(centers, 1-centers), axis=1)*0.99)
    return np.column_stack((centers, radii))


def linear_step(z, trust):
    rows = []
    for i in range(26):
        for j in range(i):
            delta = z[i, :2] - z[j, :2]
            if np.linalg.norm(delta) < 1e-12:
                return None
            pair_direction = delta / np.linalg.norm(delta)
            pair_row = np.zeros(78)
            pair_row[3 * i:3 * i + 2] = -pair_direction
            pair_row[3 * j:3 * j + 2] = pair_direction
            pair_row[3 * i + 2] = 1.0
            pair_row[3 * j + 2] = 1.0
            rows.append(pair_row)
    rhs = [0.0]*len(rows)
    for i in range(26):
        for axis in (0, 1):
            for sign, bound in ((-1.0, 0.0), (1.0, 1.0)):
                row = np.zeros(78)
                row[3*i+axis] = sign
                row[3*i+2] = 1.0
                rows.append(row)
                rhs.append(bound)
    constraint_matrix = np.asarray(rows)
    constraint_bounds = np.asarray(rhs)
    variable_bounds = []
    for x, y, r in z:
        variable_bounds.extend([(max(0., x-trust), min(1., x+trust)),
                                (max(0., y-trust), min(1., y+trust)), (0., .5)])
    objective = np.zeros(78)
    objective[2::3] = -1.0
    lp_result = linprog(objective, A_ub=constraint_matrix, b_ub=constraint_bounds, bounds=variable_bounds, method="highs")
    if not lp_result.success or not np.all(np.isfinite(lp_result.x)):
        return None
    return lp_result.x.reshape(26, 3)


def refine(circles, iterations):
    best = [list(row) for row in circles]
    best_score = exact_score(best)
    restart_seed = _seed
    restart_rng = np.random.default_rng(restart_seed)
    deadline = time.monotonic() + 45.0
    z = np.asarray(best, dtype=float)
    stalled = 0
    run_steps = 0
    restart = 0
    for step in range(iterations):
        if time.monotonic() >= deadline:
            break
        trust = (0.025, 0.06, 0.12)[(run_steps//8) % 3]
        proposal = linear_step(z, trust)
        run_steps += 1
        if proposal is None:
            stalled = 5
        else:
            output = emitted(proposal)
            if output is None:
                stalled = 5
            else:
                score = exact_score(output)
                if score > best_score:
                    best, best_score = output, score
                gain = float(np.sum(proposal[:, 2])-np.sum(z[:, 2]))
                # Repair removes solver tolerance violations before relinearizing.
                z = np.asarray(output, dtype=float)
                stalled = stalled + 1 if gain < 1e-9 else 0
        if stalled >= 5 or run_steps >= 48:
            restart += 1
            if restart >= 24:
                break
            base = np.asarray(best, dtype=float)[:, :2]
            amplitude = (0.003, 0.01, 0.025, 0.055)[(restart-1) % 4]
            centers = base + restart_rng.normal(0., amplitude, size=(26, 2))
            if restart % 5 == 0:
                # A distinct staggered arrangement explores a different topology.
                centers = np.array([((col + .5 + .22*(row % 2))/6.,
                                     (row+.5)/5.)
                                    for row in range(5) for col in range(6)])
                centers = centers[restart_rng.permutation(30)[:26]]
                centers += restart_rng.normal(0., .012, size=(26, 2))
            fresh = conservative_start(centers)
            if fresh is None:
                z = np.asarray(best, dtype=float)
            else:
                z = fresh
            stalled = 0
            run_steps = 0
    return best


def handle(request):
    global _state, _seed
    op = request['op']
    if op == 'reset':
        if type(request['seed']) is not int or request['seed'] < 0:
            raise ValueError('seed')
        _seed = request['seed']
        _state = None
        return {'ok': True}
    if op == 'initialize':
        _state = request['circles']
        return {'ok': True}
    if op == 'optimize':
        if request['refine']:
            _state = refine(_state, request['iterations'])
        return {'ok': True}
    if op == 'result':
        return {'circles': _state}
    raise ValueError('operation')
