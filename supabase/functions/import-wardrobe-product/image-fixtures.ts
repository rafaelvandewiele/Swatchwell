// Test-only, valid baseline grayscale JPEG: constant gray pixels encoded with
// a one-symbol DC and AC Huffman table. No image library needed at runtime.
export function jpegFixture(width=800,height=1200):Uint8Array{
  const header=Uint8Array.from(atob("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAPoAlgBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8A"),c=>c.charCodeAt(0));
  header[94]=height>>>8;header[95]=height&255;
  header[96]=width>>>8;header[97]=width&255;
  const bits=2*Math.ceil(width/8)*Math.ceil(height/8);
  const bytes=new Uint8Array(header.length+Math.ceil(bits/8)+2);
  bytes.set(header);
  if(bits%8)bytes[bytes.length-3]=(1<<(8-bits%8))-1;
  bytes[bytes.length-2]=255;bytes[bytes.length-1]=217;
  return bytes;
}
