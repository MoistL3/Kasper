const express = require('express');
const folder_controller = require('../controllers/folder-controller.js');
const { protect } = require('../middlewares/auth-middleware.js');
const { folder_file_upload } = require('../middlewares/upload-middleware.js');

const router = express.Router();

router.use(protect); // every folder route is private

router.get('/', folder_controller.list_my_folders);
router.post('/', folder_controller.create_my_folder);
router.patch('/:id', folder_controller.rename_my_folder);
router.delete('/:id', folder_controller.delete_my_folder);

router.get('/:id/files', folder_controller.list_folder_files);
router.post('/:id/files', folder_file_upload, folder_controller.upload_folder_file);
router.delete('/:id/files/:fileId', folder_controller.delete_folder_file);

module.exports = router;