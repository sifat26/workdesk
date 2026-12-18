declare module 'mammoth/mammoth.browser' {
  export interface ImageConverter {
    readonly __mammothBrand: 'ImageConverter';
  }
  export function convertToHtml(
    input: { arrayBuffer: ArrayBuffer },
    options?: {
      externalFileAccess?: boolean;
      includeEmbeddedStyleMap?: boolean;
      convertImage?: ImageConverter;
      styleMap?: string[];
    },
  ): Promise<{ value: string; messages: { type: string; message: string }[] }>;
  export const images: {
    imgElement(convert: (image: unknown) => Promise<{ src: string }>): ImageConverter;
  };
}
