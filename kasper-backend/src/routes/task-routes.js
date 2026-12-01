const express = require('express');
const task_controller = require('../controllers/task-controller.js');
const { protect } = require('../middlewares/auth-middleware.js');

const router = express.Router();

router.use(protect); // every task route is private

router.get('/', task_controller.list_my_tasks);
router.post('/', task_controller.create_my_task);
router.patch('/:id', task_controller.update_my_task);
router.delete('/:id', task_controller.delete_my_task);

module.exports = router;