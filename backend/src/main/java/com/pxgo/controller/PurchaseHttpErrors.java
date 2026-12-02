package com.pxgo.controller;

import java.sql.SQLTransientException;
import java.util.List;

import com.pxgo.dto.ApiError;
import com.pxgo.service.Purchasing;

import jakarta.persistence.LockTimeoutException;
import jakarta.persistence.PessimisticLockException;
import jakarta.persistence.QueryTimeoutException;
import jakarta.validation.ConstraintViolationException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.transaction.TransactionTimedOutException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.ServletRequestBindingException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * 只轉換送單 controller 已選定後的輸入／用例失敗，不承諾統一所有 HTTP 錯誤。
 * 找不到 method 或不支援媒體類型等路由層問題由 Spring 的預設處理負責。
 * 正常商品不足、異價與不可售不會經過此 advice。
 */
@RestControllerAdvice(assignableTypes = PurchaseSubmissionController.class)
@Profile("local-dev")
class PurchaseHttpErrors extends ResponseEntityExceptionHandler {
    private static final Logger LOG = LoggerFactory.getLogger(PurchaseHttpErrors.class);
    private static final String RETRY_MESSAGE = "Retry with the same key and original contents to confirm the result.";

    @ExceptionHandler(Purchasing.Rejected.class)
    ResponseEntity<Object> rejected(Purchasing.Rejected failure) {
        return switch (failure.reason()) {
            case DUPLICATE_PRODUCT -> response(HttpStatus.BAD_REQUEST, new ApiError("INVALID_REQUEST",
                    "Each product must appear only once.",
                    List.of(new ApiError.FieldError("items", "DUPLICATE_PRODUCT", "A product ID is repeated."))));
            case BUYER_INELIGIBLE -> error(HttpStatus.FORBIDDEN, "BUYER_INELIGIBLE",
                    "This buyer cannot submit a new purchasing request.");
            case SUBMISSION_NOT_FOUND -> error(HttpStatus.NOT_FOUND, "SUBMISSION_NOT_FOUND",
                    "The purchasing request was not found.");
            case SUBMISSION_CONTENT_CONFLICT -> error(HttpStatus.CONFLICT, "SUBMISSION_CONTENT_CONFLICT",
                    "Retry the original contents with this key; use a new key for another purchase.");
        };
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException failure,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<ApiError.FieldError> fields = failure.getBindingResult().getFieldErrors().stream()
                .map(field -> new ApiError.FieldError(field.getField(), fieldCode(field.getCode()), "The field is invalid."))
                .toList();
        return response(HttpStatus.BAD_REQUEST, new ApiError("INVALID_REQUEST", "Check the request fields.", fields));
    }

    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(HttpMessageNotReadableException failure,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return error(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Check the JSON fields and integer values.");
    }

    @Override
    protected ResponseEntity<Object> handleServletRequestBindingException(ServletRequestBindingException failure,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return error(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Check the required request headers.");
    }

    /**
     * 僅轉換 controller 明確丟出的 UUID 輸入錯誤與本機 context 衝突。
     * scope 錯誤不回傳原 header、目前 token 或例外文字，也不進入購買用例。
     *
     * @param failure controller 的明確 HTTP 失敗
     * @param headers Spring 準備的回應標頭
     * @param status 原始 HTTP 狀態
     * @param request 目前 Web 請求
     * @return 安全的既有 ApiError 形狀，其餘狀態仍由 Spring 處理
     */
    @Override
    protected ResponseEntity<Object> handleErrorResponseException(org.springframework.web.ErrorResponseException failure,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        if (failure instanceof ResponseStatusException scoped
                && status.value() == 409 && "LOCAL_DEVELOPMENT_CONTEXT_CHANGED".equals(scoped.getReason())) {
            return error(HttpStatus.CONFLICT, "LOCAL_DEVELOPMENT_CONTEXT_CHANGED",
                    "The local development context has changed. Reload the current products before submitting.");
        }
        if (failure instanceof ResponseStatusException && status.value() == 400) {
            return error(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "A canonical UUID is required.");
        }
        return super.handleErrorResponseException(failure, headers, status, request);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    ResponseEntity<Object> invalid(ConstraintViolationException failure) {
        return error(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Check the request fields.");
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<Object> unexpected(Exception failure) {
        if (isTransient(failure)) {
            LOG.warn("Purchasing temporarily unavailable", failure);
            return error(HttpStatus.SERVICE_UNAVAILABLE, "PURCHASING_TEMPORARILY_UNAVAILABLE", RETRY_MESSAGE);
        }
        LOG.error("Purchasing request failed", failure);
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "PURCHASING_FAILED", RETRY_MESSAGE);
    }

    private boolean isTransient(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof TransientDataAccessException || cause instanceof SQLTransientException
                    || cause instanceof LockTimeoutException || cause instanceof PessimisticLockException
                    || cause instanceof QueryTimeoutException || cause instanceof TransactionTimedOutException
                    || cause instanceof CannotCreateTransactionException) {
                return true;
            }
        }
        return false;
    }

    private String fieldCode(String validationCode) {
        return switch (validationCode == null ? "" : validationCode) {
            case "NotNull" -> "REQUIRED";
            case "Positive" -> "POSITIVE_INTEGER_REQUIRED";
            case "Size" -> "ITEM_COUNT_OUT_OF_RANGE";
            default -> "INVALID_VALUE";
        };
    }

    private ResponseEntity<Object> error(HttpStatus status, String code, String message) {
        return response(status, new ApiError(code, message, null));
    }

    private ResponseEntity<Object> response(HttpStatus status, ApiError body) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(body);
    }
}
