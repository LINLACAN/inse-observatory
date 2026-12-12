"""Deterministic single-peak Raman nominal-temperature calibration starter.

handle accepts finite JSON dicts with exactly the fields documented below.
reset: {op:'reset',seed: nonnegative integer}; returns exactly {ok:true}.
Clears every prior model. Seeds initialize randomness only, never workload identity.
update: {op:'update',spectra:[10 spectrum objects]}; returns exactly {ok:true}.
Each spectrum has exactly id (anonymous string), axis (435 finite numbers),
intensity (435 finite numbers, zero placeholder when missing), mask (435 booleans),
and temperature (finite allowed calibration nominal K). Negative intensities valid.
One update after reset replaces calibration. No query truth is supplied.
predict: {op:'predict',spectra:[5 spectrum objects]}; query objects have the same
fields except temperature is absent. Returns exactly {predictions:[5 objects]}.
Prediction objects have exactly id (matching query ID), accepted (boolean),
temperature (finite number or null), interval ([finite lower,upper] or null).
For accepted predictions temperature is required; ordered intervals optional (null
receives worst interval penalty). For rejected predictions both values are null.
No additional response keys or diagnostics are permitted. IDs have no semantics;
input orders are independent random permutations. reset clears state, update fits,
predict does not update it. Arbitrary valid seeds and workloads must be accepted.
Messages are inline JSON, no files, base64 or chunk protocol needed for these bounded
shapes. Responses must be <64 MiB including framing; predictions bounded to +/-1e6 K.
One reset, update, predict per episode. Constant-spectrum and permuted-label controls
exercise this same implementation with matched inputs/budgets. No objective or
curriculum control is promised. Fitted centers are latent, never reference truth.
Intervals are calibration-residual descriptive intervals, not absolute thermometry.
"""

import math
import numpy as np
from scipy.optimize import least_squares

def stable_scalar_sum(values): return math.fsum(values)

def peak(s):
    x=np.asarray(s['axis'],dtype=float); y=np.asarray(s['intensity'],dtype=float)
    m=np.asarray(s['mask'],dtype=bool)&(x>=105)&(x<=125)
    x=x[m]; y=y[m]
    if len(x)<12: raise ValueError('insufficient_peak_data')
    offset=float(np.median(y)); amplitude=max(float(np.max(y)-offset),1.)
    def residual(p):
        a,c,w,b,d=p
        return a/(1+((x-c)/w)**2)+b+d*(x-115)-y
    result=least_squares(residual,[amplitude,float(x[np.argmax(y)]),2.,offset,0.],
        bounds=([0.,105.,.2,-1e7,-1e6],[1e8,125.,10.,1e7,1e6]),max_nfev=200)
    if not result.success or not np.isfinite(result.x).all(): raise ValueError('peak_fit_failed')
    return float(result.x[1])

def fit_model(spectra):
    centers=np.asarray([peak(s) for s in spectra]); t=np.asarray([s['temperature'] for s in spectra])
    center=float(centers.mean()); scale=float(centers.std())
    if scale<1e-8: return (center,1.,float(np.median(t)),0.,float(np.max(abs(t-np.median(t)))))
    z=(centers-center)/scale
    slope=float(stable_scalar_sum(z*(t-t.mean()))/(np.dot(z,z)+.01)); intercept=float(t.mean())
    radius=max(1.,float(np.quantile(abs(t-(intercept+slope*z)),.9,method='higher')))
    return center,scale,intercept,slope,radius

def predict_model(model,spectra):
    center,scale,intercept,slope,radius=model; predictions=[]
    for s in spectra:
        try:
            value=float(np.clip(intercept+slope*(peak(s)-center)/scale,0,1000))
            predictions.append(dict(id=s['id'],accepted=True,temperature=value,interval=[value-radius,value+radius]))
        except (ValueError,RuntimeError,FloatingPointError):
            predictions.append(dict(id=s['id'],accepted=False,temperature=None,interval=None))
    return predictions

_model=None
def handle(request):
    global _model
    op=request['op']
    if op=='reset':
        _model=None
        return {'ok':True}
    if op=='update':
        _model=fit_model(request['spectra'])
        return {'ok':True}
    if op=='predict':
        if _model is None: raise ValueError('update required')
        return {'predictions':predict_model(_model,request['spectra'])}
    raise ValueError('unknown operation')
