const folder_service = require('../services/folder-service.js');

const list_my_folders = async (req, res, next) => {
    try {
        const result = await folder_service.list_folders(req.user._id, req.query);
        res.status(200).json({ status: 'success', data: result });
    } catch (error) {
        next(error);
    }
};

const create_my_folder = async (req, res, next) => {
    try {
        const folder = await folder_service.create_folder(req.user._id, req.body);
        res.status(201).json({ status: 'success', data: { folder } });
    } catch (error) {
        next(error);
    }
};

const rename_my_folder = async (req, res, next) => {
    try {
        const folder = await folder_service.rename_folder(req.user._id, req.params.id, req.body);
        res.status(200).json({ status: 'success', data: { folder } });
    } catch (error) {
        next(error);
    }
};

const delete_my_folder = async (req, res, next) => {
    try {
        await folder_service.delete_folder(req.user._id, req.params.id);
        res.status(204).send();
    } catch (error) {
        next(error);
    }
};

const list_folder_files = async (req, res, next) => {
    try {
        const data = await folder_service.list_files(req.user._id, req.params.id, req.query);
        res.status(200).json({ status: 'success', data });
    } catch (error) {
        next(error);
    }
};

const presign_folder_file = async (req, res, next) => {
    try {
        const result = await folder_service.presign_file(req.user._id, req.body);
        res.status(200).json({ status: 'success', data: result });
    } catch (error) {
        next(error);
    }
};

const confirm_folder_file = async (req, res, next) => {
    try {
        const result = await folder_service.confirm_file(req.user._id, req.body);
        res.status(201).json({ status: 'success', data: result });
    } catch (error) {
        next(error);
    }
};

const delete_folder_file = async (req, res, next) => {
    try {
        await folder_service.delete_file(req.user._id, req.params.id, req.params.fileId);
        res.status(204).send();
    } catch (error) {
        next(error);
    }
};

module.exports = {
    list_my_folders,
    create_my_folder,
    rename_my_folder,
    delete_my_folder,
    list_folder_files,
    presign_folder_file,
    confirm_folder_file,
    delete_folder_file,
};