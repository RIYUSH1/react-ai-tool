// src/components/ImageUpload.jsx
import { useState } from "react";

function ImageUpload({ onUpload }) {
  const [preview, setPreview] = useState(null);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setPreview(reader.result);
      onUpload(reader.result); // send base64 to parent
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-col items-start space-y-2">
      <input
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        id="image-upload"
      />
      <label
        htmlFor="image-upload"
        className="bg-purple-600 px-4 py-2 rounded cursor-pointer hover:bg-purple-700"
      >
        📷 Upload Image
      </label>
      {preview && (
        <img
          src={preview}
          alt="preview"
          className="max-w-[200px] mt-2 rounded shadow"
        />
      )}
    </div>
  );
}

export default ImageUpload;
