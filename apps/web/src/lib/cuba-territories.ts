// The catalogue comes from EV Pro's existing engineering forms. The browser
// test compares this list with the shipped editor, without loading its iframe.
export const territories:Record<string,string[]> = {
  "Pinar del Río": ["Sandino", "Mantua", "Guane", "Minas de Matahambre", "Viñales", "La Palma", "Los Palacios", "Consolación del Sur", "Pinar del Río", "San Luis", "San Juan y Martínez"],
  "Artemisa": ["Bahía Honda", "Mariel", "Guanajay", "Caimito", "Bauta", "San Antonio de los Baños", "Güira de Melena", "Alquízar", "Artemisa", "Candelaria", "San Cristóbal"],
  "La Habana": ["Playa", "Plaza de la Revolución", "Centro Habana", "La Habana Vieja", "Regla", "La Habana del Este", "Guanabacoa", "San Miguel del Padrón", "Diez de Octubre", "Cerro", "Marianao", "La Lisa", "Boyeros", "Arroyo Naranjo", "Cotorro"],
  "Mayabeque": ["Bejucal", "San José de las Lajas", "Jaruco", "Santa Cruz del Norte", "Madruga", "Nueva Paz", "San Nicolás", "Güines", "Melena del Sur", "Batabanó", "Quivicán"],
  "Matanzas": ["Matanzas", "Cárdenas", "Martí", "Colón", "Perico", "Jovellanos", "Pedro Betancourt", "Limonar", "Unión de Reyes", "Ciénaga de Zapata", "Jagüey Grande", "Calimete", "Los Arabos"],
  "Cienfuegos": ["Aguada de Pasajeros", "Rodas", "Palmira", "Lajas", "Cruces", "Cumanayagua", "Cienfuegos", "Abreus"],
  "Villa Clara": ["Corralillo", "Quemado de Güines", "Sagua la Grande", "Encrucijada", "Camajuaní", "Caibarién", "Remedios", "Placetas", "Santa Clara", "Cifuentes", "Santo Domingo", "Ranchuelo", "Manicaragua"],
  "Sancti Spíritus": ["Yaguajay", "Jatibonico", "Taguasco", "Cabaiguán", "Fomento", "Trinidad", "Sancti Spíritus", "La Sierpe"],
  "Ciego de Ávila": ["Chambas", "Morón", "Bolivia", "Primero de Enero", "Ciro Redondo", "Florencia", "Majagua", "Ciego de Ávila", "Venezuela", "Baraguá"],
  "Camagüey": ["Carlos Manuel de Céspedes", "Esmeralda", "Sierra de Cubitas", "Minas", "Nuevitas", "Guáimaro", "Sibanicú", "Camagüey", "Florida", "Vertientes", "Jimaguayú", "Najasa", "Santa Cruz del Sur"],
  "Las Tunas": ["Manatí", "Puerto Padre", "Jesús Menéndez", "Majibacoa", "Las Tunas", "Jobabo", "Colombia", "Amancio"],
  "Holguín": ["Gibara", "Rafael Freyre", "Banes", "Antilla", "Báguanos", "Holguín", "Calixto García", "Cacocum", "Urbano Noris", "Cueto", "Mayarí", "Frank País", "Sagua de Tánamo", "Moa"],
  "Granma": ["Río Cauto", "Cauto Cristo", "Jiguaní", "Bayamo", "Yara", "Manzanillo", "Campechuela", "Media Luna", "Niquero", "Pilón", "Bartolomé Masó", "Buey Arriba", "Guisa"],
  "Santiago de Cuba": ["Contramaestre", "Mella", "San Luis", "Segundo Frente", "Songo - La Maya", "Santiago de Cuba", "Palma Soriano", "Tercer Frente", "Guamá"],
  "Guantánamo": ["El Salvador", "Manuel Tames", "Yateras", "Baracoa", "Maisí", "Imías", "San Antonio del Sur", "Caimanera", "Guantánamo", "Niceto Pérez"],
  "Isla de la Juventud": ["Isla de la Juventud"]
};
export const sectors:string[]=['Industria','Transporte','Construcción','Comercio','Hotelería','Gastronomía','Agricultura','Almacenamiento','Servicios','Telecomunicaciones','Otra'];
export const provinces=Object.keys(territories);
export const municipalities=(province:string)=>Object.hasOwn(territories,province)?territories[province]:[];
// Keep legacy spellings (and values imported from earlier installations).
export const withExisting=(items:string[],value:string)=>value&&!items.includes(value)?[value,...items]:items;
