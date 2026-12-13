import type {LocalScope} from './local-scope.js';
export interface ProposedMaterial {id:string;name:string;unit:string;qty:number;discipline:string;dataStatus:string;proviewKey:string;proviewMaterialId:string;proviewMaterialRevision:number}
export interface InventoryTransferPreview {
 added:ProposedMaterial[];
 changed:{id:string;key:string;previousQty:unknown;proposedQty:number;previousUnit:unknown;proposedUnit:string}[];
 unchanged:string[];
 removed:{id:string;key:string;name:string}[];
 change:{site:string;key:'materials';value:unknown[]};
 requiresConfirmation:true;
 automaticRemoval:false;
 automaticPriceChange:false;
}
export function prepareInventoryTransfer(input:{project:unknown;scope:LocalScope;scene:unknown;library:unknown;uuid?:()=>string}):InventoryTransferPreview;
