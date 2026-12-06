// Real, tiny encoded synthetic solid-colour fixtures generated with Pillow.
// These are image-format fixtures, not pictures from a retailer.
const decode=(value:string)=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
export const jpegFixtureBase64="/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAsICAoIBwsKCQoNDAsNERwSEQ8PESIZGhQcKSQrKigkJyctMkA3LTA9MCcnOEw5PUNFSElIKzZPVU5GVEBHSEX/wAALCAH0AZABAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/AIg"+"A".repeat(1049)+"/9k=";
export const jpegFixture=()=>decode(jpegFixtureBase64);
export const smallJpeg=()=>decode("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAsICAoIBwsKCQoNDAsNERwSEQ8PESIZGhQcKSQrKigkJyctMkA3LTA9MCcnOEw5PUNFSElIKzZPVU5GVEBHSEX/wAALCAAZABQBAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/AIgAAA//2Q==");
export const pngFixture=()=>decode("iVBORw0KGgoAAAANSUhEUgAAAZAAAAH0AQAAAAA7oUYtAAAAL0lEQVR42u3BAQ0AAADCoPdPbQ8HFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHwaY5wAAZEwiKMAAAAASUVORK5CYII=");
export const smallPng=()=>decode("iVBORw0KGgoAAAANSUhEUgAAABQAAAAZAQAAAAAZbDN+AAAADElEQVR42mNgoD0AAABkAAG4me+ZAAAAAElFTkSuQmCC");
export const webpFixture=()=>decode("UklGRiwAAABXRUJQVlA4TCAAAAAvj8F8AAdQvLo1rf8BIUHi//cmIvqf8Z///Oc///k/Cw==");
export const smallWebp=()=>decode("UklGRh4AAABXRUJQVlA4TBEAAAAvEwAGAAdQvLo1rf+BiOh/AAA=");
