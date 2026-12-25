// Keep the full calendar and status filters in one viewport when possible,
// accounting for the sticky header and the actual rendered calendar height.
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
export function calendarFocusTarget({calendarTop,calendarBottom,filtersBottom,viewportHeight,topInset=0,bottomInset=12,maxScroll=Infinity}){
 const usableBottom=Math.max(topInset+1,viewportHeight-bottomInset);
 const available=usableBottom-topInset;
 const upper=calendarTop-topInset;
 const lower=filtersBottom-usableBottom;
 const centered=(calendarTop+calendarBottom)/2-(topInset+usableBottom)/2;
 // When both panels fit, center the calendar, but never hide the filter bar.
 // On unusually short screens, keep the calendar itself as visible as possible.
 const target=lower<=upper?clamp(centered,lower,upper):
  calendarBottom-calendarTop<=available?clamp(centered,calendarBottom-usableBottom,upper):upper;
 return clamp(target,0,maxScroll);
}
