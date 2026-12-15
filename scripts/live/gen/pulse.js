import { pocket } from './pocket.js';
import { dialogue } from './dialogue.js';
export function score(A){
 const cycle=A.cyc??Math.floor(A.x.idx/6),seed=Math.imul(cycle+731,2654435761)>>>0;
 const unit=i=>((seed>>>i)&255)/255;
 const family=(seed>>>10)%4;
 const motif=[[3,2,1,3],[2,2,3,2],[1,3,2,1],[2,3,3,1]][family].slice();
 const pivot=(seed>>>17)%4;
 motif[pivot]=1+(motif[pivot]+((seed>>>22)&1))%3;
 A.pulse={cycle:[4,8,8,16][(seed>>>6)%4],seed,motif,wood:unit(3),lift:A.x.energy??.55,space:.2+.55*unit(13),tension:unit(19),pocket:Math.min(.65,.14+.3*unit(7)+.4*(A.out.swing??0))};
 dialogue(A);return A;
}
export function perform(A,kit,bass){pocket(A,kit,bass);return {kit,bass}}
