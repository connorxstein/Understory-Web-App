export const edgeLabel = (i: number) => `E${i + 1}`;
export const vertexLabel = (i: number) => `V${i + 1}`;

export function slabName(index: number, total: number): string {
  if (index === 0) return 'Grade slab';
  if (index === total) return 'Top slab';
  return `Slab @ L${index + 1}`;
}
