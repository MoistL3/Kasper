const express = require('express');
const folder_controller = require('../controllers/folder-controller.js');
const { protect } = require('../middlewares/auth-middleware.js');

const router = express.Router();

router.use(protect); // every folder route is private

router.get('/', folder_controller.list_my_folders);
router.post('/', folder_controller.create_my_folder);
router.patch('/:id', folder_controller.rename_my_folder);
router.delete('/:id', folder_controller.delete_my_folder);

router.post('/files/presign', folder_controller.presign_folder_file);
router.post('/files/confirm', folder_controller.confirm_folder_file);
router.get('/:id/files', folder_controller.list_folder_files);
router.delete('/:id/files/:fileId', folder_controller.delete_folder_file);

module.exports = router;