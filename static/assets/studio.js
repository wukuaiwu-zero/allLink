// Smart Home 3D Studio 4.1.1 · refreshed by scripts/sync-studio.cjs
/* earcut 3.3.0
ISC License

Copyright (c) 2026, Mapbox

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
*/
const studioGeometry = (() => {
'use strict';
const exports = {}, module = { exports };
!function(t,n){"object"==typeof exports&&"undefined"!=typeof module?n(exports):"function"==typeof define&&define.amd?define(["exports"],n):n((t="undefined"!=typeof globalThis?globalThis:t||self).earcut={})}(this,function(t){"use strict";const n=new Set,e=[];let r=!1,x=0,o=0;function i(t,n,e,r,o){let i=null;const l=H(t,n,e,r);if(x+=o?Math.abs(l):-Math.abs(l),o===l>0)for(let x=n;x<e;x+=r)i=B(x/r|0,t[x],t[x+1],i);else for(let x=e-r;x>=n;x-=r)i=B(x/r|0,t[x],t[x+1],i);return i&&_(i,i.next)&&(C(i),i=i.next),i}function l(t,e=t){const x=e===t;let o,i=t;do{o=!1,i===i.next||0!==n.size&&n.has(i)||!_(i,i.next)&&0!==T(i.prev,i,i.next)?(x||i!==e)&&(i=i.next,o=!x):((x||i===e)&&(e=i.prev),r=!0,C(i),i=i.prev,o=!0)}while(o||i!==e);return e}function f(t,n,e,x,i){i&&function(t,n,e,r){let x=t,o=0;do{x.z=N(x.x,x.y,n,e,r),z[o++]=x,x=x.next}while(x!==t);!function(t){if(t<=32){for(let n=1;n<t;n++){const t=z[n],e=t.z;let r=n-1;for(;r>=0&&z[r].z>e;)z[r+1]=z[r],r--;z[r+1]=t}return}I.length<t&&(I=new Uint32Array(t),j=new Uint32Array(t),U=new Array(t));for(let n=0;n<t;n++)I[n]=z[n].z;F(t,z,I,U,j,0),F(t,U,j,z,I,8),F(t,z,I,U,j,16),F(t,U,j,z,I,24)}(o);let i=null;for(let t=0;t<o;t++){const n=z[t];n.prevZ=i,i&&(i.nextZ=n),i=n}i.nextZ=null,z.fill(null,0,o),U.fill(null,0,o)}(t,e,x,i);let f=t,a=!1,h=!!i&&function(t){let n=t;do{if(T(n.prev,n,n.next)>=0)return!1;n=n.next}while(n!==t);return!0}(t),p=0;for(;t.prev!==t.next;){const o=t.prev,v=t.next,M=T(o,t,v);if(M<0&&(h||(i?c(t,e,x,i):u(t))))n.push(o.i,t.i,v.i),p-=M,C(t),t=v,f=v;else if(h=!1,(t=v)===f){if(r=!1,t=l(t),r){f=t;continue}if(!a){f=t=y(t,n),a=!0;continue}s(t);break}}o+=p}function u(t){const n=t.prev,e=t,r=t.next,x=n.x,o=e.x,i=r.x,l=n.y,f=e.y,u=r.y,c=Math.min(x,o,i),y=Math.min(l,f,u),s=Math.max(x,o,i),a=Math.max(l,f,u);let h=r.next;for(;h!==n;){if(h.x>=c&&h.x<=s&&h.y>=y&&h.y<=a&&(x!==h.x||l!==h.y)&&P(x,l,o,f,i,u,h.x,h.y)&&T(h.prev,h,h.next)>=0)return!1;h=h.next}return!0}function c(t,n,e,r){const x=t.prev,o=t,i=t.next,l=x.x,f=o.x,u=i.x,c=x.y,y=o.y,s=i.y,a=Math.min(l,f,u),h=Math.min(c,y,s),p=Math.max(l,f,u),v=Math.max(c,y,s),M=N(a,h,n,e,r),d=N(p,v,n,e,r);let g=t.prevZ;for(;g&&g.z>=M;){if(g.x>=a&&g.x<=p&&g.y>=h&&g.y<=v&&g!==i&&(l!==g.x||c!==g.y)&&P(l,c,f,y,u,s,g.x,g.y)&&T(g.prev,g,g.next)>=0)return!1;g=g.prevZ}let m=t.nextZ;for(;m&&m.z<=d;){if(m.x>=a&&m.x<=p&&m.y>=h&&m.y<=v&&m!==i&&(l!==m.x||c!==m.y)&&P(l,c,f,y,u,s,m.x,m.y)&&T(m.prev,m,m.next)>=0)return!1;m=m.nextZ}return!0}function y(t,n){let e=t,r=!1;do{const x=e.prev,i=e.next.next;D(x,e,e.next,i,!1)&&L(x,i)&&L(i,x)&&(n.push(x.i,e.i,i.i),o+=Math.abs(T(x,e,i)),C(e),C(e.next),e=t=i,r=!0),e=e.next}while(e!==t);return r?l(e):e}function s(t){let n=t;do{let t=n.next.next;for(;t!==n.prev;){if(n.i!==t.i&&S(n,t)){let r=q(n,t);return n=l(n,n.next),r=l(r,r.next),void e.push(r,n)}t=t.next}n=n.next}while(n!==t)}let a=!1;function h(t,n){return t.x-n.x||t.y-n.y||(t.next.y-t.y)/(t.next.x-t.x)-(n.next.y-n.y)/(n.next.x-n.x)}function p(t,n){const e=function(t,n){let e=n;const r=t.x,x=t.y;let o,i=-1/0;if(_(t,e))return e;for(let n=0,l=0;n<d;n++,l+=4){if(x<M[l+1]||x>M[l+3]||M[l]>r||M[l+2]<=i)continue;const f=b(n);e=Z(n);do{if(_(t,e.next))return e.next;if(x<=e.y&&x>=e.next.y&&e.next.y!==e.y){const t=e.x+(x-e.y)*(e.next.x-e.x)/(e.next.y-e.y);if(t<=r&&t>i&&(i=t,o=e.x<e.next.x?e:e.next,t===r))return o}e=e.next}while(e!==f)}if(!o)return null;const l=o.x,f=o.y,u=Math.min(x,f),c=Math.max(x,f);let y=1/0;for(let n=0,s=0;n<d;n++,s+=4){if(M[s+2]<l||M[s]>r||M[s+3]<u||M[s+1]>c)continue;const a=b(n);e=Z(n);do{if(r>=e.x&&e.x>=l&&r!==e.x&&P(x<f?r:i,x,l,f,x<f?i:r,x,e.x,e.y)){const n=Math.abs(x-e.y)/(r-e.x);(L(e,t)||e.y===x&&e.next.y===x&&e.next.x>r)&&(n<y||n===y&&(e.x>o.x||e.x===o.x&&A(o,e)))&&(o=e,y=n)}e=e.next}while(e!==a)}return o}(t,n);if(!e)return n;const r=q(e,t);w(e,r.next.next),l(r.prev,r);const x=e.prev;return 0===T(x,e,t)&&(x.x-e.x)*(t.x-e.x)+(x.y-e.y)*(t.y-e.y)<0?e:l(e,e.next)}const v=16;let M=new Float64Array(0),d=0;const g=[],m=[];function w(t,n){let e=t;do{const t=d++;g[t]=e;let r=e.x,x=e.y,o=e.x,i=e.y,l=0;do{const n=e.next;e.z=t,n.x<r&&(r=n.x),n.x>o&&(o=n.x),n.y<x&&(x=n.y),n.y>i&&(i=n.y),e=n}while(++l<v&&e!==n);m[t]=e;const f=4*t;M[f]=r,M[f+1]=x,M[f+2]=o,M[f+3]=i}while(e!==n)}function b(t){let n=m[t];for(;n.prev.next!==n;)n=n.next;return m[t]=n,n}function Z(t){let n=g[t];for(;n.prev.next!==n;)n=n.next;return g[t]=n,n}function A(t,n){return T(t.prev,t,n.prev)<0&&T(n.next,t,t.next)<0}const z=[];let U=[],I=new Uint32Array(0),j=new Uint32Array(0);const k=new Uint32Array(256);function F(t,n,e,r,x,o){k.fill(0);for(let n=0;n<t;n++)k[e[n]>>>o&255]++;let i=0;for(let t=0;t<256;t++){const n=k[t];k[t]=i,i+=n}for(let i=0;i<t;i++){const t=e[i],l=k[t>>>o&255]++;r[l]=n[i],x[l]=t}}function N(t,n,e,r,x){return(t=1431655765&((t=858993459&((t=252645135&((t=16711935&((t=(t-e)*x|0)|t<<8))|t<<4))|t<<2))|t<<1))|(n=1431655765&((n=858993459&((n=252645135&((n=16711935&((n=(n-r)*x|0)|n<<8))|n<<4))|n<<2))|n<<1))<<1}function O(t){let n=t,e=t;do{(n.x<e.x||n.x===e.x&&n.y<e.y)&&(e=n),n=n.next}while(n!==t);return e}function P(t,n,e,r,x,o,i,l){return(x-i)*(n-l)>=(t-i)*(o-l)&&(t-i)*(r-l)>=(e-i)*(n-l)&&(e-i)*(o-l)>=(x-i)*(r-l)}function S(t,n){const e=_(t,n)&&T(t.prev,t,t.next)>0&&T(n.prev,n,n.next)>0;return t.next.i!==n.i&&(e||L(t,n)&&L(n,t)&&(0!==T(t.prev,t,n.prev)||0!==T(t,n.prev,n)))&&!function(t,n){const e=Math.min(t.x,n.x),r=Math.max(t.x,n.x),x=Math.min(t.y,n.y),o=Math.max(t.y,n.y);let i=t;do{const l=i.next;if(i.x>r&&l.x>r||i.x<e&&l.x<e||i.y>o&&l.y>o||i.y<x&&l.y<x)i=l;else{if(i.i!==t.i&&l.i!==t.i&&i.i!==n.i&&l.i!==n.i&&D(i,l,t,n))return!0;i=l}}while(i!==t);return!1}(t,n)&&(e||function(t,n){let e=t,r=!1;const x=(t.x+n.x)/2,o=(t.y+n.y)/2;do{const t=e.next;e.y>o!=t.y>o&&x<(t.x-e.x)*(o-e.y)/(t.y-e.y)+e.x&&(r=!r),e=t}while(e!==t);return r}(t,n))}function T(t,n,e){return(n.y-t.y)*(e.x-n.x)-(n.x-t.x)*(e.y-n.y)}function _(t,n){return t.x===n.x&&t.y===n.y}function D(t,n,e,r,x=!0){const o=T(t,n,e),i=T(t,n,r),l=T(e,r,t),f=T(e,r,n);return(o>0&&i<0||o<0&&i>0)&&(l>0&&f<0||l<0&&f>0)||!!x&&(!(0!==o||!E(t,e,n))||(!(0!==i||!E(t,r,n))||(!(0!==l||!E(e,t,r))||!(0!==f||!E(e,n,r)))))}function E(t,n,e){return n.x<=Math.max(t.x,e.x)&&n.x>=Math.min(t.x,e.x)&&n.y<=Math.max(t.y,e.y)&&n.y>=Math.min(t.y,e.y)}function L(t,n){return T(t.prev,t,t.next)<0?T(t,n,t.next)>=0&&T(t,t.prev,n)>=0:T(t,n,t.prev)<0||T(t,t.next,n)<0}function q(t,n){const e=G(t.i,t.x,t.y),r=G(n.i,n.x,n.y),x=t.next,o=n.prev;return t.next=n,n.prev=t,e.next=x,x.prev=e,r.next=e,e.prev=r,o.next=r,r.prev=o,r}function B(t,n,e,r){const x=G(t,n,e);return r?(x.next=r.next,x.prev=r,r.next.prev=x,r.next=x):(x.prev=x,x.next=x),x}function C(t){t.next.prev=t.prev,t.prev.next=t.next,t.prevZ&&(t.prevZ.nextZ=t.nextZ),t.nextZ&&(t.nextZ.prevZ=t.prevZ),a&&function(t,n){const e=4*t.z;n.x<M[e]&&(M[e]=n.x),n.y<M[e+1]&&(M[e+1]=n.y),n.x>M[e+2]&&(M[e+2]=n.x),n.y>M[e+3]&&(M[e+3]=n.y)}(t.prev,t.next)}function G(t,n,e){return{i:t,x:n,y:e,prev:null,next:null,z:0,prevZ:null,nextZ:null}}function H(t,n,e,r){const x=t[n+1];let o=0;for(let i=n,l=e-r;i<e;i+=r)o+=(t[l]-t[i])*(t[i+1]-x+(t[l+1]-x)),l=i;return o}let J,K,Q,R,V,W=0,X=0;function Y(t,n,e,r,x,o){return(e-t)*(o-n)-(r-n)*(x-t)}function $(t,n,e,r,x,o,i,l){const f=t-i,u=n-l,c=e-i,y=r-l,s=x-i,a=o-l,h=f*f+u*u,p=c*c+y*y,v=s*s+a*a,M=h+p+v;return f*(y*v-p*a)-u*(c*v-p*s)+h*(c*a-y*s)<=1e-13*M*M}function tt(t){return t-t%3+(t+1)%3}t.default=function(t,r,u=2){const c=r&&r.length,y=c?r[0]*u:t.length;n.size&&n.clear(),x=o=0;let s=i(t,0,y,u,!0);const g=[];if(!s||s.next===s.prev)return g;let m=0,b=0,Z=0;if(c&&(s=function(t,e,r,x){const o=[];for(let r=0,l=e.length;r<l;r++){const f=i(t,e[r]*x,r<l-1?e[r+1]*x:t.length,x,!1);f===f.next&&n.add(f),o.push(O(f))}o.sort(h),function(t,n){const e=Math.ceil((t+2*n)/v)+n+2;M.length<4*e&&(M=new Float64Array(4*e));d=0}(t.length/x,e.length),w(r,r),a=!0;for(let t=0;t<o.length;t++)r=p(o[t],r);return a=!1,l(r)}(t,r,s,u)),t.length>80*u){m=t[0],b=t[1];let n=m,e=b;for(let r=u;r<y;r+=u){const x=t[r],o=t[r+1];x<m&&(m=x),o<b&&(b=o),x>n&&(n=x),o>e&&(e=o)}Z=Math.max(n-m,e-b),Z=0!==Z?32767/Z:0}for(f(s,g,m,b,Z);e.length;)f(e.pop(),g,m,b,Z);return g},t.deviation=function(t,n,e,r){const x=n&&n.length,o=x?n[0]*e:t.length;let i=Math.abs(H(t,0,o,e));if(x)for(let r=0,x=n.length;r<x;r++){const o=n[r]*e,l=r<x-1?n[r+1]*e:t.length;i-=Math.abs(H(t,o,l,e))}let l=0;for(let n=0;n<r.length;n+=3){const x=r[n]*e,o=r[n+1]*e,i=r[n+2]*e;l+=Math.abs((t[x]-t[i])*(t[o+1]-t[x+1])-(t[x]-t[o])*(t[i+1]-t[x+1]))}if(0===l){let n=0;for(let r=0;r<t.length;r+=e)n=Math.max(n,Math.abs(t[r]),Math.abs(t[r+1]));return Math.abs(i)<=t.length*n*n*Number.EPSILON?0:1}return Math.abs((l-i)/i)},t.flatten=function(t){const n=[],e=[],r=t[0][0].length;let x=0;for(const o of t){for(const t of o)for(let e=0;e<r;e++)n.push(t[e]);x&&o.length&&e.push(x),x+=o.length}return{vertices:n,holes:e,dimensions:r}},t.lastDeviation=function(){return o===x?0:Math.abs((o-x)/x)},t.refine=function(t,n,e=2){const r=t,x=r.length;if(x<6)return;let o=!1;for(let t=0,i=0;0===i&&t<x;t+=3){const x=r[t]*e,l=r[t+1]*e,f=r[t+2]*e;i=Y(n[x],n[x+1],n[l],n[l+1],n[f],n[f+1]),o=i<0}!function(t){(!J||J.length<t)&&(J=new Int32Array(t));(!K||K.length<t)&&(K=new Int32Array(t));(!V||V.length<t)&&(V=new Uint8Array(t));let n=1;for(;n<4*t;)n<<=1;(!Q||Q.length<n)&&(Q=new Int32Array(n),R=new Uint32Array(n));W=n-1}(x),X++,K.fill(-1,0,x);let i=0;for(let t=0;t<x;t++){const n=r[t],e=r[tt(t)],x=n<e?n:e,o=n<e?e:n;let l=(Math.imul(x,2654435761)^Math.imul(o,2246822507))&W;for(;R[l]===X;){const n=Q[l];if(-1!==n){const e=r[n],f=r[tt(n)];if(e===x&&f===o||e===o&&f===x){K[t]=n,K[n]=t,Q[l]=-1,V[n]=1,J[i++]=n;break}}l=l+1&W}R[l]!==X&&(Q[l]=t,R[l]=X)}for(;i>0;){const t=J[--i];V[t]=0;const x=K[t];if(-1===x)continue;const l=t-t%3,f=x-x%3,u=l+(t+2)%3,c=l+(t+1)%3,y=f+(x+2)%3,s=f+(x+1)%3,a=r[u],h=r[o?c:t],p=r[o?t:c],v=r[y],M=n[a*e],d=n[a*e+1],g=n[h*e],m=n[h*e+1],w=n[p*e],b=n[p*e+1],Z=n[v*e],A=n[v*e+1];if(!$(M,d,g,m,w,b,Z,A)&&Y(M,d,g,m,Z,A)>0&&Y(M,d,Z,A,w,b)>0){r[t]=v,r[x]=a;const n=K[y],e=K[u];K[t]=n,-1!==n&&(K[n]=t),K[x]=e,-1!==e&&(K[e]=x),K[u]=y,K[y]=u,-1!==n&&0===V[t]&&(V[t]=1,J[i++]=t),-1!==e&&0===V[x]&&(V[x]=1,J[i++]=x),-1!==K[c]&&0===V[c]&&(V[c]=1,J[i++]=c),-1!==K[s]&&0===V[s]&&(V[s]=1,J[i++]=s)}}},Object.defineProperty(t,"__esModule",{value:!0})});
const earcut = exports.default;
// core/scanFile.ts
function requireValid(test, message = '扫描数据不完整或超出范围') {
    if (!test)
        throw new Error(message);
}
function record(value) {
    requireValid(value && typeof value === 'object' && !Array.isArray(value));
    return value;
}
function list(value, max = 512) {
    requireValid(Array.isArray(value) && value.length <= max);
    return value;
}
function label(value) {
    requireValid(typeof value === 'string' && value.trim() && value.length <= 200);
    return value.trim();
}
function number(value, min = -500, max = 500) {
    requireValid(typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max);
    return value;
}
function vector(value, size) {
    const v = list(value, size);
    requireValid(v.length === size);
    return v.map(n => number(n));
}
// Apple exports column-major transforms in local plane coordinates.
function rawElement(value, kind) {
    const s = record(value);
    const [w, h, d] = vector(s.dimensions, 3);
    const m = vector(s.transform, 16);
    const key = (v) => (typeof v === 'string' ? v : Object.keys(record(v))[0]);
    return {
        id: label(s.identifier),
        kind: kind ?? label(key(s.category)),
        x: m[12],
        y: m[13],
        z: m[14],
        w,
        h,
        d,
        yaw: Math.atan2(-m[2], m[0]),
        confidence: key(s.confidence ?? 'unknown'),
        parent: typeof s.parentIdentifier === 'string' ? s.parentIdentifier : undefined
    };
}
function rawRoom(r) {
    const floors = list(r.floors ?? [], 32)
        .map(v => {
        const f = record(v), t = vector(f.transform, 16);
        return list(f.polygonCorners ?? []).map(p => {
            const [x, y, z] = vector(p, 3);
            return [t[0] * x + t[4] * y + t[8] * z + t[12], t[2] * x + t[6] * y + t[10] * z + t[14]];
        });
    })
        .filter(p => p.length >= 3);
    return {
        id: 'roomplan',
        name: '扫描房间',
        floors,
        photos: [],
        walls: list(r.walls).map(w => rawElement(w, 'wall')),
        openings: ['window', 'door', 'opening'].flatMap(k => list(r[k + 's'] ?? []).map(v => rawElement(v, k))),
        objects: list(r.objects ?? []).map(o => rawElement(o))
    };
}
function element(v) {
    const e = record(v);
    return {
        id: label(e.id),
        kind: label(e.kind),
        x: number(e.x),
        y: number(e.y),
        z: number(e.z),
        w: number(e.w, 0.001, 100),
        h: number(e.h, 0.001, 30),
        d: number(e.d, 0, 100),
        yaw: number(e.yaw, -Math.PI * 2, Math.PI * 2),
        confidence: label(e.confidence ?? 'unknown'),
        parent: typeof e.parent === 'string' ? e.parent : undefined
    };
}
function parseScan(input, images = new Map()) {
    const doc = record(input);
    const apple = doc.format == null && Array.isArray(doc.walls);
    requireValid(apple || (doc.format === 'AllLinkScan' && doc.version === 1 && doc.unit === 'm'), '请选择 AllLink 扫描项目或单间 RoomPlan JSON。');
    const rooms = apple ? [rawRoom(doc)] : list(doc.rooms, 64);
    requireValid(rooms.length, '项目里没有已完成的房间。');
    let elements = 0;
    const names = new Set();
    const parsed = rooms.map(value => {
        const r = record(value);
        const walls = list(r.walls).map(element), openings = list(r.openings).map(element);
        const objects = list(r.objects).map(element);
        const id = label(r.id);
        requireValid(!names.has(id), '房间编号重复。');
        names.add(id);
        requireValid(walls.length >= 3 && walls.every(w => w.kind === 'wall'), '至少需要三面墙。');
        requireValid(openings.every(o => ['window', 'door', 'opening'].includes(o.kind)));
        const floors = list(r.floors, 32).map(poly => {
            const corners = list(poly);
            requireValid(corners.length >= 3);
            return corners.map(p => vector(p, 2));
        });
        const photos = list(r.photos).map(value => {
            const p = record(value), path = label(p.path);
            requireValid(/^[\w-]+\/photo-\d+\.jpg$/i.test(path) && path.startsWith(id + '/'), '照片路径无效。');
            const t = vector(p.transform, 16);
            const photo = { path, transform: t, image: images.get(path) };
            // The JPEG is upright, while ARKit records pose and intrinsics before EXIF rotation.
            const turns = p.orientation === 6 ? 1 : p.orientation === 3 ? 2 : p.orientation === 8 ? 3 : 0;
            for (let turn = 0; turn < turns; turn++) {
                for (let row = 0; row < 3; row++)
                    [t[row], t[4 + row]] = [t[4 + row], -t[row]];
            }
            if (p.intrinsics && p.width && p.height) {
                const k = list(p.intrinsics, 9);
                const width = number(p.width, 1, 32000), height = number(p.height, 1, 32000);
                const focal = number(k[turns % 2 ? 0 : 4], 1, 1e6);
                photo.lens = {
                    aspectRatio: turns % 2 ? height / width : width / height,
                    yfov: 2 * Math.atan((turns % 2 ? width : height) / (2 * focal))
                };
            }
            return photo;
        });
        elements +=
            walls.length + openings.length + objects.length + photos.length + floors.reduce((n, p) => n + p.length, 0);
        requireValid(elements <= 5000, '单次扫描数据过大，请拆成较小的项目。');
        return { id, name: label(r.name), walls, openings, objects, floors, photos,
            fixedStation: r.source === 'android-fixed-station' };
    });
    return { id: apple ? 'roomplan' : label(doc.id), rooms: parsed };
}
// core/scanGeometry.ts
function hull(points) {
    const half = (points) => {
        const result = [];
        for (const p of points) {
            while (result.length >= 2) {
                const a = result[result.length - 2], b = result[result.length - 1];
                if ((b[0] - a[0]) * (p[1] - a[1]) > (b[1] - a[1]) * (p[0] - a[0]) + 1e-6)
                    break;
                result.pop();
            }
            result.push(p);
        }
        return result.slice(0, -1);
    };
    const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return half(sorted).concat(half(sorted.reverse()));
}
function ends(e) {
    return [-0.5, 0.5].map(k => [e.x + k * e.w * Math.cos(e.yaw), e.z - k * e.w * Math.sin(e.yaw)]);
}
function bounds(points) {
    const x = points.map(p => p[0]), z = points.map(p => p[1]);
    const x0 = Math.min(...x), x1 = Math.max(...x), z0 = Math.min(...z), z1 = Math.max(...z);
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
}
function median(values) {
    return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}
function makeFloor(points, height) {
    const indices = earcut(points.flat());
    let area = 0, largest = 0, inside = points[0];
    for (let i = 0; i < indices.length; i += 3) {
        const a = points[indices[i]], b = points[indices[i + 1]], c = points[indices[i + 2]];
        const size = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
        area += size;
        if (size > largest) {
            largest = size;
            inside = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
        }
    }
    if (area < 0.2)
        throw new Error('地面轮廓无法闭合，请重新扫描房间。');
    return { points, height, indices, area, inside };
}
const kinds = {
    bed: ['bed', '床'],
    sofa: ['sofa', '沙发'],
    storage: ['wardrobe', '柜体'],
    television: ['tv', '电视'],
    toilet: ['bath', '马桶'],
    chair: ['custom', '椅子'],
    table: ['custom', '桌子'],
    bathtub: ['custom', '浴缸'],
    refrigerator: ['custom', '冰箱'],
    sink: ['custom', '水槽'],
    stove: ['custom', '灶台'],
    dishwasher: ['custom', '洗碗机'],
    washerDryer: ['custom', '洗烘机'],
    oven: ['custom', '烤箱'],
    fireplace: ['custom', '壁炉'],
    stairs: ['custom', '楼梯']
};
function buildScanPlan(survey) {
    const allWalls = survey.rooms.flatMap(r => r.walls);
    const box = bounds(allWalls.flatMap(ends));
    if (box.w < 0.3 || box.d < 0.3 || box.w > 150 || box.d > 150)
        throw new Error('扫描范围异常，请核对单位和坐标系。');
    const { cx, cz } = box;
    const walls = [], apertures = [], floors = [];
    const rooms = [], items = [], warnings = [];
    const openings = survey.rooms.flatMap(r => r.openings);
    if (survey.rooms.some(room => room.fixedStation)) {
        warnings.push('安卓定点测绘 · 尺寸和家具位置为估算值。平面图上的照片编号沿镜头方向展开。');
    }
    const seenObjects = new Set(), seenWalls = [];
    for (const room of survey.rooms) {
        const ground = median(room.walls.map(w => w.y - w.h / 2));
        const height = median(room.walls.map(w => w.h));
        if (!room.floors.length)
            warnings.push(room.name + ' 的地面由墙端点估算，请核对凹角。');
        const outlines = room.floors.length ? room.floors : [hull(room.walls.flatMap(ends))];
        const shapes = outlines.map(poly => makeFloor(poly.map(([x, z]) => [x - cx, z - cz]), height));
        floors.push(...shapes);
        const main = shapes.reduce((a, b) => (a.area > b.area ? a : b));
        const size = bounds(shapes.flatMap(s => s.points));
        const area = shapes.reduce((sum, s) => sum + s.area, 0);
        rooms.push({
            ...size,
            cx: main.inside[0],
            cz: main.inside[1],
            name: room.name,
            areaText: area.toFixed(1) + '㎡',
            kind: room.objects.some(o => o.kind === 'bed') ? 'wood' : 'marble'
        });
        for (const obj of room.objects) {
            if (seenObjects.has(obj.id))
                continue;
            seenObjects.add(obj.id);
            const [type, label] = Object.hasOwn(kinds, obj.kind) ? kinds[obj.kind] : ['custom', obj.kind];
            items.push({
                type,
                x: obj.x - cx,
                z: obj.z - cz,
                rot: obj.yaw,
                on: false,
                zone: 'main',
                overrides: {
                    label,
                    w: obj.w,
                    h: obj.h,
                    d: Math.max(0.02, obj.d),
                    mountY: Math.max(0, obj.y - obj.h / 2 - ground),
                    style: obj.kind === 'table' ? 'table' : 'block',
                    colorId: obj.kind === 'chair' ? 'wood' : 'cream'
                }
            });
        }
        for (const wall of room.walls) {
            // Shared walls can be scanned from opposite directions. Cut through both faces
            // even if RoomPlan reported a door in only one of the adjoining rooms.
            if (seenWalls.some(a => Math.hypot(wall.x - a.x, wall.z - a.z) < 0.05 &&
                Math.abs(wall.w - a.w) < 0.06 &&
                Math.abs(Math.sin(wall.yaw - a.yaw)) < 0.015))
                continue;
            seenWalls.push(wall);
            const rot = wall.yaw, cos = Math.cos(rot), sin = Math.sin(rot);
            const at = (u) => ({ x: wall.x - cx + u * cos, z: wall.z - cz - u * sin });
            const half = wall.w / 2;
            const cuts = openings
                .flatMap(o => {
                const dx = o.x - wall.x, dz = o.z - wall.z;
                const u = dx * cos - dz * sin;
                if (o.parent !== wall.id &&
                    (Math.abs(dx * sin + dz * cos) > 0.23 || Math.abs(Math.sin(o.yaw - rot)) > 0.08))
                    return [];
                const lo = Math.max(-half, u - o.w / 2), hi = Math.min(half, u + o.w / 2);
                return hi - lo > 0.05 ? [{ o, lo, hi }] : [];
            })
                .sort((a, b) => a.lo - b.lo);
            let cursor = -half;
            const fill = (end) => {
                if (end - cursor > 0.005)
                    walls.push({ ...at((cursor + end) / 2), w: end - cursor, d: 0.12, rot, height: wall.h });
            };
            for (const { o, lo, hi } of cuts) {
                if (hi <= cursor + 0.05)
                    continue;
                fill(lo);
                const start = Math.max(lo, cursor);
                const bottom = o.kind === 'window' ? Math.max(0, Math.min(wall.h - 0.05, o.y - ground - o.h / 2)) : 0;
                const top = Math.min(wall.h, bottom + o.h);
                // Joining two measured rooms matches their door centres exactly, but
                // corresponding wall segments may have different lengths. Leave a
                // gap on both segments and render a single frame and door leaf.
                const center = at((start + hi) / 2);
                if (apertures.some(a => a.kind === o.kind &&
                    Math.hypot(a.x - center.x, a.z - center.z) < 0.02 &&
                    Math.abs(a.w - (hi - start)) < 0.04 && Math.abs(Math.sin(a.rot - rot)) < 0.015)) {
                    cursor = hi;
                    continue;
                }
                apertures.push({
                    ...center,
                    rot,
                    w: hi - start,
                    bottom,
                    top,
                    ceiling: wall.h,
                    kind: o.kind
                });
                cursor = hi;
            }
            fill(half);
        }
    }
    const uncertain = survey.rooms
        .flatMap(r => [...r.walls, ...r.objects, ...r.openings])
        .filter(e => e.confidence === 'low');
    if (uncertain.length)
        warnings.push(uncertain.length + ' 处识别置信度低，请用照片核对。');
    const missing = survey.rooms.flatMap(r => r.photos).filter(p => !p.image).length;
    if (missing)
        warnings.push(missing + ' 张照片未随文件导入，可改选完整 ZIP。');
    if (openings.length && !apertures.length)
        warnings.push('门窗与墙体未对齐，请检查原始扫描。');
    if (!walls.length)
        throw new Error('未生成可用的墙体。');
    return {
        survey,
        offset: [cx, cz],
        bounds: { w: box.w + 0.2, d: box.d + 0.2 },
        rooms,
        floors,
        walls,
        apertures,
        items,
        warnings
    };
}
// data/catalog.ts
const PROP_COLORS = [
    { id: 'wood', name: '原木', rgb: [0.76, 0.6, 0.42], hex: '#c2996b' },
    { id: 'walnut', name: '胡桃', rgb: [0.46, 0.34, 0.24], hex: '#75573d' },
    { id: 'cream', name: '奶油', rgb: [0.92, 0.89, 0.83], hex: '#ebe3d4' },
    { id: 'white', name: '纯白', rgb: [0.95, 0.96, 0.97], hex: '#f2f5f7' },
    { id: 'silver', name: '银灰', rgb: [0.74, 0.77, 0.81], hex: '#bdc4cf' },
    { id: 'slate', name: '深灰', rgb: [0.27, 0.3, 0.35], hex: '#454d59' },
    { id: 'sage', name: '灰绿', rgb: [0.55, 0.66, 0.6], hex: '#8ca899' }
];
const PROP_COLOR_MAP = Object.fromEntries(PROP_COLORS.map((color) => [color.id, color]));
// engine/math.ts
function normalize(v) {
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
}
// engine/meshBatch.ts
class MeshBatch {
    constructor() {
        this.data = [];
    }
    clear() {
        this.data.length = 0;
    }
    pushTri(p0, p1, p2, n, col, mat = 0, em = 0) {
        this.data.push(p0[0], p0[1], p0[2], n[0], n[1], n[2], col[0], col[1], col[2], mat, em, p1[0], p1[1], p1[2], n[0], n[1], n[2], col[0], col[1], col[2], mat, em, p2[0], p2[1], p2[2], n[0], n[1], n[2], col[0], col[1], col[2], mat, em);
    }
    pushQuad(p0, p1, p2, p3, n, col, mat = 0, em = 0) {
        this.pushTri(p0, p1, p2, n, col, mat, em);
        this.pushTri(p0, p2, p3, n, col, mat, em);
    }
    addBox(cx, cy, cz, sx, sy, sz, rotY, col, mat = 0, em = 0) {
        const hx = sx * 0.5;
        const hy = sy * 0.5;
        const hz = sz * 0.5;
        const c = Math.cos(rotY);
        const s = Math.sin(rotY);
        const tf = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];
        const rn = (x, y, z) => [x * c + z * s, y, -x * s + z * c];
        const p000 = tf(-hx, -hy, -hz);
        const p100 = tf(hx, -hy, -hz);
        const p110 = tf(hx, hy, -hz);
        const p010 = tf(-hx, hy, -hz);
        const p001 = tf(-hx, -hy, hz);
        const p101 = tf(hx, -hy, hz);
        const p111 = tf(hx, hy, hz);
        const p011 = tf(-hx, hy, hz);
        this.pushQuad(p001, p101, p111, p011, rn(0, 0, 1), col, mat, em);
        this.pushQuad(p100, p000, p010, p110, rn(0, 0, -1), col, mat, em);
        this.pushQuad(p101, p100, p110, p111, rn(1, 0, 0), col, mat, em);
        this.pushQuad(p000, p001, p011, p010, rn(-1, 0, 0), col, mat, em);
        this.pushQuad(p011, p111, p110, p010, [0, 1, 0], col, mat, em);
        this.pushQuad(p000, p100, p101, p001, [0, -1, 0], col, mat, em);
    }
    addShadowQuad(cx, cz, sx, sz, rotY) {
        this.addBox(cx, 0.005, cz, sx, 0.002, sz, rotY, [0.05, 0.06, 0.08], 5, 0);
    }
    addCylinder(cx, cy, cz, rTop, rBot, h, segs, col, mat = 0, em = 0) {
        const hy = h * 0.5;
        for (let i = 0; i < segs; i++) {
            const a0 = (i / segs) * Math.PI * 2;
            const a1 = ((i + 1) / segs) * Math.PI * 2;
            const c0 = Math.cos(a0);
            const s0 = Math.sin(a0);
            const c1 = Math.cos(a1);
            const s1 = Math.sin(a1);
            const b0 = [cx + c0 * rBot, cy - hy, cz + s0 * rBot];
            const b1 = [cx + c1 * rBot, cy - hy, cz + s1 * rBot];
            const t1 = [cx + c1 * rTop, cy + hy, cz + s1 * rTop];
            const t0 = [cx + c0 * rTop, cy + hy, cz + s0 * rTop];
            this.pushQuad(b0, b1, t1, t0, normalize([(c0 + c1) * 0.5, 0.06, (s0 + s1) * 0.5]), col, mat, em);
            this.pushTri([cx, cy + hy, cz], t0, t1, [0, 1, 0], col, mat, em);
        }
    }
}
// engine/itemMeshBuilder.ts
/**
 * Procedural 3D builders for standard parametric furniture and custom props.
 */
function buildItemMesh(it, opaque, trans, shadowBatch, lights, isFP, animTime) {
    const { type, x, z, rot, on, w, d, h, mountY } = it;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const L = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    if (type === 'bed') {
        shadowBatch.addShadowQuad(x, z, w + 0.06, d + 0.06, rot);
        const hbT = 0.11;
        const matH = 0.32;
        const ph = L(0, h * 0.55, -d * 0.5 + hbT * 0.5);
        opaque.addBox(ph[0], ph[1], ph[2], w, h, hbT, rot, [0.44, 0.37, 0.31], 1);
        opaque.addBox(x, matH * 0.5 + 0.05, z, w - 0.04, matH, d - 0.04, rot, [0.95, 0.94, 0.91], 0);
        const pd = L(0, matH + 0.1, d * 0.12);
        opaque.addBox(pd[0], pd[1], pd[2], w, 0.13, d * 0.66, rot, [0.56, 0.5, 0.43], 0);
        const pTh = L(0, matH + 0.12, d * 0.34);
        opaque.addBox(pTh[0], pTh[1], pTh[2], w + 0.02, 0.11, d * 0.19, rot, [0.9, 0.87, 0.81], 0);
        const pCount = w <= 1.32 ? 1 : 2;
        const pw = Math.min(0.64, (w - 0.24) / pCount - 0.06);
        for (let k = 0; k < pCount; k++) {
            const px = pCount === 1 ? 0 : k === 0 ? -w * 0.24 : w * 0.24;
            const pp = L(px, matH + 0.14, -d * 0.5 + 0.32);
            opaque.addBox(pp[0], pp[1], pp[2], pw, 0.14, 0.36, rot, [0.97, 0.96, 0.94], 0);
        }
    }
    else if (type === 'wardrobe') {
        shadowBatch.addShadowQuad(x, z, w + 0.04, d + 0.04, rot);
        opaque.addBox(x, mountY + h * 0.5, z, w, h, d, rot, [0.91, 0.89, 0.85], 0);
        opaque.addBox(x, mountY + 0.04, z, w + 0.01, 0.08, d + 0.01, rot, [0.68, 0.55, 0.4], 1);
        const doors = Math.max(2, Math.round(w / 0.55));
        const dw = (w - 0.04) / doors;
        for (let i = 0; i < doors; i++) {
            const dx = -w * 0.5 + 0.02 + dw * (i + 0.5);
            const pD = L(dx, mountY + h * 0.5 + 0.02, d * 0.5 + 0.006);
            opaque.addBox(pD[0], pD[1], pD[2], dw - 0.016, h - 0.14, 0.014, rot, [0.94, 0.92, 0.88], 3);
            const hOff = i % 2 === 0 ? dw * 0.36 : -dw * 0.36;
            const pH = L(dx + hOff, mountY + Math.min(1.18, h * 0.48), d * 0.5 + 0.022);
            opaque.addBox(pH[0], pH[1], pH[2], 0.018, 0.22, 0.018, rot, [0.76, 0.62, 0.36], 3);
        }
    }
    else if (type === 'custom') {
        const rgb = (PROP_COLOR_MAP[it.colorId] || PROP_COLORS[0]).rgb;
        const y0 = mountY || 0;
        if (y0 < 0.15)
            shadowBatch.addShadowQuad(x, z, w + 0.04, d + 0.04, rot);
        if (it.style === 'table') {
            const topT = Math.min(0.05, h * 0.15);
            opaque.addBox(x, y0 + h - topT * 0.5, z, w, topT, d, rot, rgb, 1);
            const legH = Math.max(0.04, h - topT);
            const legT = Math.min(0.045, Math.min(w, d) * 0.12);
            for (const sx of [-1, 1]) {
                for (const sz of [-1, 1]) {
                    const p = L(sx * (w * 0.5 - legT), y0 + legH * 0.5, sz * (d * 0.5 - legT));
                    opaque.addBox(p[0], p[1], p[2], legT, legH, legT, rot, [0.24, 0.26, 0.3], 3);
                }
            }
        }
        else if (it.style === 'appliance') {
            opaque.addBox(x, y0 + h * 0.5, z, w, h, d, rot, rgb, 3);
            const seamY = y0 + h * (h > 1.2 ? 0.58 : 0.78);
            const pS = L(0, seamY, d * 0.5 + 0.004);
            opaque.addBox(pS[0], pS[1], pS[2], w * 0.96, 0.012, 0.008, rot, [0.18, 0.2, 0.24], 3);
            const pDisp = L(w * 0.26, y0 + h * 0.85, d * 0.5 + 0.006);
            opaque.addBox(pDisp[0], pDisp[1], pDisp[2], Math.min(0.16, w * 0.25), 0.04, 0.008, rot, [0.16, 0.72, 0.94], 3, 0.8);
            if (h < 1.1 && w >= 0.45) {
                const pDrum = L(0, y0 + h * 0.46, d * 0.5 + 0.01);
                opaque.addBox(pDrum[0], pDrum[1], pDrum[2], Math.min(w, h) * 0.56, Math.min(w, h) * 0.56, 0.02, rot, [0.22, 0.25, 0.3], 3);
            }
        }
        else if (it.style === 'cabinet') {
            const footH = Math.min(0.08, h * 0.14);
            const bodyH = Math.max(0.06, h - footH - 0.025);
            opaque.addBox(x, y0 + footH + bodyH * 0.5, z, w, bodyH, d, rot, rgb, 1);
            opaque.addBox(x, y0 + h - 0.014, z, w + 0.016, 0.028, d + 0.016, rot, [Math.min(1, rgb[0] * 1.07), Math.min(1, rgb[1] * 1.07), Math.min(1, rgb[2] * 1.07)], 1);
            for (const sx of [-1, 1]) {
                for (const sz of [-1, 1]) {
                    const p = L(sx * (w * 0.42), y0 + footH * 0.5, sz * (d * 0.42));
                    opaque.addBox(p[0], p[1], p[2], 0.035, footH, 0.035, rot, [0.25, 0.26, 0.29], 3);
                }
            }
            const rows = Math.max(1, Math.min(4, Math.round(bodyH / 0.22)));
            const rh = bodyH / rows;
            for (let r = 0; r < rows; r++) {
                const ry = y0 + footH + rh * (r + 0.5);
                const pf = L(0, ry, d * 0.5 + 0.008);
                opaque.addBox(pf[0], pf[1], pf[2], w - 0.03, rh - 0.016, 0.014, rot, [rgb[0] * 0.96, rgb[1] * 0.96, rgb[2] * 0.96], 1);
                const ph = L(0, ry, d * 0.5 + 0.022);
                opaque.addBox(ph[0], ph[1], ph[2], Math.min(0.14, w * 0.34), 0.016, 0.016, rot, [0.8, 0.66, 0.38], 3);
            }
        }
        else {
            opaque.addBox(x, y0 + h * 0.5, z, w, h, d, rot, rgb, 0);
        }
    }
    else if (type === 'ac') {
        const y = isFP ? Math.min(2.38, Math.max(mountY, 2.22)) : mountY;
        opaque.addBox(x, y, z, w, h, d, rot, [0.96, 0.97, 0.99], 3);
        const pOut = L(0, y - h * 0.32, d * 0.36);
        opaque.addBox(pOut[0], pOut[1], pOut[2], w * 0.84, 0.048, 0.07, rot, [0.15, 0.18, 0.23], 3);
        const sw = on ? 0.04 + 0.024 * Math.sin(animTime * 2.4) : 0;
        const pFlap = L(0, y - h * 0.42 - sw * 0.5, d * 0.48 + sw);
        opaque.addBox(pFlap[0], pFlap[1], pFlap[2], w * 0.82, 0.015, 0.06, rot, [0.9, 0.92, 0.96], 3);
        const pLed = L(w * 0.33, y - 0.02, d * 0.5 + 0.006);
        opaque.addBox(pLed[0], pLed[1], pLed[2], 0.08, 0.024, 0.012, rot, on ? [0.18, 0.9, 1.0] : [0.35, 0.38, 0.42], 3, on ? 1.5 : 0);
        if (on) {
            for (let k = -1; k <= 1; k++) {
                const ph = (animTime * 1.15 + (k + 1) * 0.33) % 1.0;
                const dist = 0.22 + ph * 1.45;
                const drop = ph * ph * 0.72;
                const pf = L(k * w * 0.24, y - h * 0.5 - drop, dist);
                trans.addBox(pf[0], pf[1], pf[2], 0.13, 0.02, 0.26, rot, [0.38, 0.86, 1.0], 5, 0.6);
            }
        }
    }
    else if (type === 'dining') {
        shadowBatch.addShadowQuad(x, z, w + 0.25, d + 0.25, rot);
        opaque.addBox(x, h - 0.025, z, w, 0.05, d, rot, [0.68, 0.5, 0.33], 1);
        for (const lx of [-w * 0.42, w * 0.42]) {
            for (const lz of [-d * 0.38, d * 0.38]) {
                const p = L(lx, (h - 0.05) * 0.5, lz);
                opaque.addBox(p[0], p[1], p[2], 0.048, h - 0.05, 0.048, rot, [0.24, 0.25, 0.28], 3);
            }
        }
        const pairs = w >= 1.52 ? 3 : 2;
        for (let k = 0; k < pairs; k++) {
            const cx = pairs === 2 ? (k === 0 ? -w * 0.26 : w * 0.26) : (k - 1) * w * 0.3;
            for (const side of [-1, 1]) {
                const cz = side * (d * 0.5 + 0.18);
                const cr = side < 0 ? 0 : Math.PI;
                const r = rot + cr;
                const ps = L(cx, 0.43, cz);
                opaque.addBox(ps[0], ps[1], ps[2], 0.38, 0.042, 0.36, r, [0.76, 0.72, 0.67], 0);
                const pb = L(cx, 0.65, cz + side * 0.16);
                opaque.addBox(pb[0], pb[1], pb[2], 0.38, 0.4, 0.042, r, [0.56, 0.42, 0.3], 1);
                for (const dx of [-0.14, 0.14]) {
                    for (const dz of [-0.13, 0.13]) {
                        const pl = L(cx + dx, 0.21, cz + dz);
                        opaque.addBox(pl[0], pl[1], pl[2], 0.03, 0.42, 0.03, r, [0.26, 0.27, 0.3], 3);
                    }
                }
            }
        }
    }
    else if (type === 'sofa') {
        if (!it.scanned) {
            const prug = L(0, 0.012, d * 0.62);
            opaque.addBox(prug[0], prug[1], prug[2], w + 0.22, 0.014, d * 1.95, rot, [0.85, 0.81, 0.74], 0);
        }
        shadowBatch.addShadowQuad(x, z, w + 0.06, d + 0.06, rot);
        const fab = [0.76, 0.73, 0.69];
        const cush = [0.83, 0.8, 0.76];
        opaque.addBox(x, 0.18, z, w, 0.2, d * 0.9, rot, [0.64, 0.61, 0.57], 0);
        const pb = L(0, h * 0.66, -d * 0.36);
        opaque.addBox(pb[0], pb[1], pb[2], w, h * 0.64, 0.17, rot, fab, 0);
        for (const ax of [-w * 0.5 + 0.09, w * 0.5 - 0.09]) {
            const pa = L(ax, 0.4, 0.02);
            opaque.addBox(pa[0], pa[1], pa[2], 0.17, 0.42, d * 0.88, rot, fab, 0);
        }
        const nCush = w >= 2.4 ? 4 : 3;
        const cw = (w - 0.38) / nCush;
        for (let k = 0; k < nCush; k++) {
            const pc = L(-w * 0.5 + 0.19 + cw * (k + 0.5), 0.34, 0.08);
            opaque.addBox(pc[0], pc[1], pc[2], cw - 0.03, 0.14, d * 0.68, rot, cush, 0);
        }
        if (it.scanned)
            return;
        const pct = L(0, 0.32, d * 1.05);
        shadowBatch.addShadowQuad(pct[0], pct[2], Math.min(1.25, w * 0.55), 0.52, rot);
        opaque.addBox(pct[0], pct[1], pct[2], Math.min(1.22, w * 0.54), 0.04, 0.5, rot, [0.72, 0.58, 0.42], 1);
        opaque.addBox(pct[0], 0.16, pct[2], Math.min(0.85, w * 0.38), 0.28, 0.32, rot, [0.22, 0.24, 0.27], 3);
    }
    else if (type === 'desk') {
        shadowBatch.addShadowQuad(x, z, w + 0.04, d + 0.04, rot);
        opaque.addBox(x, h - 0.022, z, w, 0.044, d, rot, [0.76, 0.62, 0.45], 1);
        for (const lx of [-w * 0.44, w * 0.44]) {
            const pl = L(lx, (h - 0.044) * 0.5, 0);
            opaque.addBox(pl[0], pl[1], pl[2], 0.044, h - 0.044, d * 0.85, rot, [0.24, 0.26, 0.3], 3);
        }
        const pMon = L(0, h + 0.2, -d * 0.24);
        opaque.addBox(pMon[0], pMon[1], pMon[2], Math.min(0.62, w * 0.48), 0.32, 0.03, rot, [0.14, 0.16, 0.19], 3);
        const pCh = L(0, 0.44, d * 0.72);
        opaque.addBox(pCh[0], pCh[1], pCh[2], 0.42, 0.06, 0.4, rot, [0.34, 0.38, 0.44], 0);
        const pChB = L(0, 0.67, d * 0.72 + 0.18);
        opaque.addBox(pChB[0], pChB[1], pChB[2], 0.42, 0.42, 0.05, rot, [0.34, 0.38, 0.44], 0);
    }
    else if (type === 'kitchen') {
        shadowBatch.addShadowQuad(x, z, w + 0.04, d + 0.04, rot);
        opaque.addBox(x, h * 0.48, z, w, h * 0.95, d, rot, [0.85, 0.86, 0.88], 3);
        opaque.addBox(x, h - 0.02, z, w + 0.02, 0.045, d + 0.03, rot, [0.96, 0.96, 0.95], 3);
        const pSt = L(-w * 0.16, h + 0.01, 0);
        opaque.addBox(pSt[0], pSt[1], pSt[2], Math.min(0.72, w * 0.4), 0.02, d * 0.68, rot, [0.12, 0.13, 0.15], 3);
        for (const bx of [-w * 0.26, -w * 0.06]) {
            const pb = L(bx, h + 0.025, 0);
            opaque.addCylinder(pb[0], pb[1], pb[2], 0.095, 0.105, 0.015, 10, [0.3, 0.32, 0.36], 3);
        }
        const pSk = L(w * 0.26, h + 0.005, 0);
        opaque.addBox(pSk[0], pSk[1], pSk[2], Math.min(0.5, w * 0.28), 0.02, d * 0.62, rot, [0.64, 0.68, 0.72], 3);
    }
    else if (type === 'bath' && it.scanned) {
        const ceramic = [0.96, 0.96, 0.97];
        const tank = L(0, mountY + h * 0.64, -d * 0.35);
        opaque.addBox(tank[0], tank[1], tank[2], w, h * 0.72, d * 0.3, rot, ceramic, 3);
        const bowl = L(0, mountY + h * 0.25, d * 0.14);
        const r = Math.min(w * 0.49, d * 0.36);
        opaque.addCylinder(bowl[0], bowl[1], bowl[2], r, r * 0.76, h * 0.5, 16, ceramic, 3);
        opaque.addCylinder(bowl[0], mountY + h * 0.5, bowl[2], r * 0.77, r * 0.77, .01, 16, [0.68, 0.74, 0.8], 3);
    }
    else if (type === 'bath') {
        const pToi = L(-w * 0.32, 0.24, 0.02);
        shadowBatch.addShadowQuad(pToi[0], pToi[2], 0.42, 0.58, rot);
        opaque.addBox(pToi[0], 0.55, pToi[2], 0.36, 0.42, 0.19, rot, [0.96, 0.96, 0.97], 3);
        const pBowl = L(-w * 0.32, 0.21, 0.24);
        opaque.addCylinder(pBowl[0], pBowl[1], pBowl[2], 0.18, 0.14, 0.38, 12, [0.97, 0.97, 0.98], 3);
        const pVan = L(w * 0.24, 0.42, 0.05);
        shadowBatch.addShadowQuad(pVan[0], pVan[2], 0.68, 0.44, rot);
        opaque.addBox(pVan[0], pVan[1], pVan[2], 0.68, 0.78, 0.42, rot, [0.76, 0.79, 0.83], 3);
        opaque.addBox(pVan[0], 0.82, pVan[2], 0.7, 0.04, 0.44, rot, [0.96, 0.96, 0.96], 3);
        const pMir = L(w * 0.24, 1.46, -0.14);
        opaque.addBox(pMir[0], pMir[1], pMir[2], 0.58, 0.72, 0.03, rot, [0.74, 0.84, 0.92], 3, 0.18);
    }
    else if (type === 'floorLamp') {
        shadowBatch.addShadowQuad(x, z, w, d, 0);
        opaque.addCylinder(x, 0.025, z, 0.17, 0.18, 0.05, 12, [0.76, 0.62, 0.36], 3);
        opaque.addCylinder(x, h * 0.48, z, 0.02, 0.02, h * 0.92, 8, [0.78, 0.64, 0.38], 3);
        opaque.addCylinder(x, h - 0.12, z, 0.15, 0.22, 0.3, 12, on ? [1.0, 0.91, 0.7] : [0.87, 0.85, 0.8], 0, on ? 1.65 : 0);
        if (on && lights.length < 10) {
            lights.push({ pos: [x, h - 0.12, z, 5.2], col: [1.38, 0.98, 0.54, 1] });
        }
    }
    else if (type === 'ceilingLight') {
        const y = isFP ? 2.67 : 2.4;
        opaque.addCylinder(x, y + 0.025, z, w * 0.5, w * 0.5, 0.035, 14, [0.24, 0.27, 0.31], 3);
        opaque.addCylinder(x, y - 0.01, z, w * 0.44, w * 0.44, 0.032, 14, on ? [1.0, 0.96, 0.88] : [0.88, 0.89, 0.91], 3, on ? 1.9 : 0);
        if (on && lights.length < 10) {
            lights.push({ pos: [x, y - 0.22, z, 6.4], col: [1.2, 1.06, 0.88, 1] });
        }
    }
    else if (type === 'tv' && it.scanned) {
        opaque.addBox(x, mountY + h / 2, z, w, h, d, rot, [.09, .1, .12], 3);
        const face = L(0, mountY + h / 2, d / 2);
        opaque.addBox(...face, w * .95, h * .94, .01, rot, on ? [.25, .6, .9] : [.06, .07, .09], 3, on ? 1.4 : 0);
    }
    else if (type === 'tv') {
        shadowBatch.addShadowQuad(x, z, w + 0.04, d + 0.04, rot);
        opaque.addBox(x, 0.21, z, w, 0.38, d, rot, [0.28, 0.3, 0.34], 1);
        opaque.addBox(x, 0.42, z, w + 0.02, 0.03, d + 0.02, rot, [0.76, 0.62, 0.46], 1);
        const tvW = Math.min(w * 0.82, 1.55);
        const pTv = L(0, 0.92, -0.04);
        opaque.addBox(pTv[0], pTv[1], pTv[2], tvW, 0.74, 0.04, rot, [0.09, 0.1, 0.12], 3);
        const pScr = L(0, 0.92, -0.005);
        const pulse = 0.86 + 0.14 * Math.sin(animTime * 2.1);
        opaque.addBox(pScr[0], pScr[1], pScr[2], tvW - 0.08, 0.67, 0.016, rot, on ? [0.24 * pulse, 0.58 * pulse, 0.96 * pulse] : [0.06, 0.07, 0.09], 3, on ? 1.55 : 0);
        if (on && lights.length < 10) {
            const pl = L(0, 0.92, 0.52);
            lights.push({ pos: [pl[0], pl[1], pl[2], 4.6], col: [0.34, 0.62, 1.08, 1] });
        }
    }
    else if (type === 'plant') {
        shadowBatch.addShadowQuad(x, z, w, d, 0);
        opaque.addCylinder(x, 0.2, z, 0.18, 0.14, 0.4, 10, [0.9, 0.88, 0.84], 3);
        opaque.addCylinder(x, 0.39, z, 0.16, 0.16, 0.03, 10, [0.28, 0.22, 0.17], 0);
        opaque.addCylinder(x, h * 0.52, z, 0.023, 0.03, h * 0.44, 6, [0.44, 0.32, 0.22], 0);
        opaque.addBox(x, h * 0.76, z, w * 0.88, h * 0.24, d * 0.88, rot + 0.4, [0.25, 0.52, 0.29], 0);
        opaque.addBox(x + 0.04, h * 0.9, z - 0.03, w * 0.62, h * 0.18, d * 0.62, rot + 1.1, [0.33, 0.6, 0.34], 0);
    }
}
return { parseScan, buildScanPlan, MeshBatch, buildItemMesh };
})();
