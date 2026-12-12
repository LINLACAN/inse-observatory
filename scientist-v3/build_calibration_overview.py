"""Layout-only native vector replacement for the unreadable overview."""
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch
from pathlib import Path
fig,ax=plt.subplots(figsize=(5.5,2.30))
fig.subplots_adjust(left=0,right=1,bottom=0,top=1)
ax.set(xlim=(0,5.5),ylim=(0,2.55));ax.axis('off')
blue='#e8f1f8'; gray='#f2f3f4'; edge='#425a6b'
def box(x,y,w,h,text,color=blue):
    ax.add_patch(FancyBboxPatch((x,y),w,h,boxstyle='round,pad=0.025,rounding_size=0.05',facecolor=color,edgecolor=edge,linewidth=.8))
    ax.text(x+w/2,y+h/2,text,ha='center',va='center',fontsize=9.5,linespacing=1.25,color='#182b39')
def arrow(a,b):
    ax.annotate('',xy=b,xytext=a,arrowprops=dict(arrowstyle='->',color=edge,lw=1.1,shrinkA=2,shrinkB=2))
box(.06,1.72,1.78,.62,'Masked calibration\nspectra + nominal labels')
box(2.07,1.72,1.18,.62,'Fitted centers')
box(3.52,1.72,1.9,.62,'Inverse calibration')
arrow((1.87,2.03),(2.04,2.03));arrow((3.28,2.03),(3.49,2.03))
box(.06,.85,1.78,.62,'Anonymous query\nspectra')
box(2.07,.85,1.18,.62,'Fitted centers')
box(3.52,.85,1.9,.62,'Predictions +\nresidual intervals')
arrow((1.87,1.16),(2.04,1.16));arrow((3.28,1.16),(3.49,1.16));arrow((4.47,1.69),(4.47,1.50))
ax.text(.07,.51,'Paired: original vs scalar-summation change',fontsize=9.5,va='center',color='#182b39')
ax.text(.07,.19,'Controls: constant spectra / permuted labels',fontsize=9.5,va='center',color='#182b39')
Path('figures').mkdir(exist_ok=True)
fig.savefig('figures/calibration_overview.pdf')
fig.savefig('figures/calibration_overview.png',dpi=450)
