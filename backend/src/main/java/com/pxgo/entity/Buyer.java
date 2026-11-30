package com.pxgo.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 送單所需的最小買方資格，不是會員或認證模型。
 * 送單先鎖定此資料列，協調同買方的去重與新意圖資格判斷。
 */
@Entity
@Table(name = "buyer")
public class Buyer {
    @Id
    private Integer id;
    private boolean enabled;

    /** 僅供 JPA 載入。 */
    protected Buyer() {
    }

    /**
     * 是否可建立新的購買意圖；停用不取消舊紀錄的讀取／重播權。
     *
     * @return 新送單資格
     */
    public boolean isEnabled() {
        return enabled;
    }
}
