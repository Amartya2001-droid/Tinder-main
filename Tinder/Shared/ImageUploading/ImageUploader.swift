//
//  ImageUploader.swift
//  HeartSync
//
//  Created by Stephan Dowless on 2/3/24.
//

import UIKit
import FirebaseStorage
import FirebaseAuth

enum ImageUploaderError: Error {
    case invalidData
}

struct ImageUploader {
    func uploadImage(image: UIImage) async throws -> String {
        guard let uid = Auth.auth().currentUser?.uid,
              let imageData = image.jpegData(compressionQuality: 0.5),
              imageData.count <= 5 * 1024 * 1024 else { throw ImageUploaderError.invalidData }
        let ref = Storage.storage().reference(withPath: "profile_images/\(uid)/\(NSUUID().uuidString)")
        
        do {
            let metadata = StorageMetadata()
            metadata.contentType = "image/jpeg"
            let _ = try await ref.putDataAsync(imageData, metadata: metadata)
            let url = try await ref.downloadURL()
            return url.absoluteString
        } catch {
            print("DEBUG: Failed to upload image \(error.localizedDescription)")
            throw error
        }
    }
}
