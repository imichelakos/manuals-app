import type { Lexicon } from './types';

/** Ισπανικά: μόνο όσα χρειάζονται τα παραστατικά· συμπληρώνεται όταν έρθει η σειρά της γλώσσας. */
export const es: Lexicon = {
  receipt: {
    document: ['RECIBO', 'FACTURA', 'IVA', 'IMPORTE', 'NIF', 'CIF'],
    total: ['IMPORTE'],
    tax: ['IVA'],
    company: ['SA'],
    notStore: ['FACTU'],
    sku: ['REFERENCIA', 'COD(?:IGO)?\\.?\\s?(?:ART(?:ICULO)?|PRODUCTO)'],
    protection: ['GARANTIA', 'SEGURO', 'PROTECCION'],
    service: ['ENVIO', 'DESCUENTO', 'ENTREGA', 'PORTES'],
    header: ['descripcion', 'cantidad', 'cant', 'precio', 'precio unitario', 'importe', 'total', 'referencia', 'iva'],
  },
  categories: {
    collectible: ['joya', 'joyas', 'escultura', 'reloj de pulsera', 'antiguedad', 'filatelia'],
  },
  columns: {
    name: ['nombre', 'articulo', 'producto', 'objeto'],
    brand: ['marca', 'fabricante'],
    model: ['modelo'],
    serial: ['numero de serie'],
    category: ['categoria'],
    room: ['habitacion', 'ubicacion', 'lugar'],
    tags: ['etiquetas'],
    date: ['fecha de compra'],
    store: ['tienda', 'comprado en', 'vendedor'],
    price: ['precio', 'precio de compra'],
    value: ['valor', 'valor de reposicion'],
    currency: ['moneda', 'divisa'],
    warrantyUntil: ['fin de garantia', 'garantia hasta'],
    quantity: ['cantidad'],
    notes: ['notas', 'descripcion', 'comentarios'],
  },
};
